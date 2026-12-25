package local.energy;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.util.StringUtils;
import org.springframework.web.bind.annotation.*;

import javax.servlet.http.HttpServletRequest;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;

/** 仅对接演示用的三个业务接口。凭据和登录响应只保留在服务端。 */
@RestController
@RequestMapping("/api/ontology")
public class ChatProxyController {
    private static final String HEALTH = "/api/health";
    private static final String DIAGNOSIS = "/api/apps/alarm-judge";
    private static final String QA = "/api/qa/ask";
    private final ObjectMapper json;
    private final String base;
    private final String username;
    private final String password;
    private String token;

    public ChatProxyController(ObjectMapper json, @Value("${ontology.base:}") String base,
                               @Value("${ontology.username:}") String username,
                               @Value("${ontology.password:}") String password) {
        this.json = json;
        this.base = base.trim().replaceAll("/+$", "");
        this.username = username;
        this.password = password;
    }

    @RequestMapping(value = "/proxy", method = {RequestMethod.GET, RequestMethod.POST})
    public ResponseEntity<ObjectNode> proxy(HttpServletRequest request, @RequestParam("path") String path,
                                            @RequestBody(required = false) ObjectNode body) {
        ObjectNode payload = null;
        if (HEALTH.equals(path)) {
            if (!"GET".equals(request.getMethod()) || body != null) return invalid();
        } else if (DIAGNOSIS.equals(path) || QA.equals(path)) {
            if (!"POST".equals(request.getMethod()) || body == null || body.size() != 1) return invalid();
            boolean qa = QA.equals(path);
            String field = qa ? "question" : "device";
            String value = body.path(field).textValue();
            if (!StringUtils.hasText(value) || value.length() > (qa ? 1000 : 128)) return invalid();
            payload = json.createObjectNode().put(field, value.trim());
            if (qa) payload.put("topK", 5);
        } else {
            return invalid();
        }

        if (base.isEmpty() || !StringUtils.hasText(username) || !StringUtils.hasText(password)) {
            return error(503, "服务端尚未配置本体平台连接，请联系演示管理员");
        }
        try {
            String current = login(null);
            byte[] result = exchange(path, payload, current);
            if (result == null) {
                // 令牌过期时只重试一次。多个并发请求共享刷新结果。
                result = exchange(path, payload, login(current));
            }
            if (result == null) throw new IOException();
            ObjectNode data;
            if (QA.equals(path)) {
                data = json.createObjectNode().put("answer", answer(new String(result, StandardCharsets.UTF_8)));
            } else {
                data = unpack(result);
                if (HEALTH.equals(path)) {
                    data.retain("status", "service", "time", "version");
                } else {
                    data.retain("matched", "generatedAt", "summary", "notice", "verdict", "info",
                            "actions", "steps", "source", "evidenceSummary");
                }
            }
            ObjectNode response = json.createObjectNode().put("code", 0);
            response.set("data", data);
            return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(response);
        } catch (IOException | IllegalArgumentException e) {
            return error(502, QA.equals(path) ? "本体平台问答服务暂不可用" : "本体平台连接或认证失败");
        }
    }

    private ResponseEntity<ObjectNode> invalid() {
        return error(400, "不支持的对话请求或参数");
    }

    private ResponseEntity<ObjectNode> error(int status, String message) {
        return ResponseEntity.status(status).cacheControl(CacheControl.noStore())
                .body(json.createObjectNode().put("code", status).put("message", message));
    }

    private synchronized String login(String expired) throws IOException {
        if (token == null || token.equals(expired)) {
            ObjectNode credentials = json.createObjectNode().put("username", username).put("password", password);
            String next = unpack(exchange("/api/auth/login", credentials, null)).path("token").textValue();
            if (!StringUtils.hasText(next)) throw new IOException();
            token = next;
        }
        return token;
    }

    private ObjectNode unpack(byte[] bytes) throws IOException {
        if (bytes == null) throw new IOException();
        JsonNode response = json.readTree(bytes);
        if (response.path("code").asInt(-1) != 0 || !response.path("data").isObject()) throw new IOException();
        return (ObjectNode) response.get("data");
    }

    HttpURLConnection open(String path) throws IOException {
        URL url = new URL(base + path);
        if (!"https".equals(url.getProtocol()) && !"http".equals(url.getProtocol())) throw new IOException();
        return (HttpURLConnection) url.openConnection();
    }

    // 401 返回 null 供调用方刷新令牌，重定向和其它非成功响应均不透传。
    private byte[] exchange(String path, ObjectNode payload, String bearer) throws IOException {
        HttpURLConnection conn = open(path);
        try {
            conn.setInstanceFollowRedirects(false);
            conn.setConnectTimeout(8000);
            conn.setReadTimeout(90000);
            conn.setRequestMethod(payload == null ? "GET" : "POST");
            conn.setRequestProperty("Accept", QA.equals(path) ? "text/event-stream" : "application/json");
            if (bearer != null) conn.setRequestProperty("Authorization", "Bearer " + bearer);
            if (payload != null) {
                conn.setDoOutput(true);
                conn.setRequestProperty("Content-Type", "application/json; charset=UTF-8");
                try (OutputStream out = conn.getOutputStream()) {
                    json.writeValue(out, payload);
                }
            }
            int status = conn.getResponseCode();
            if (status == 401) return null;
            if (status != 200) throw new IOException();
            try (InputStream input = conn.getInputStream()) {
                ByteArrayOutputStream buffer = new ByteArrayOutputStream();
                byte[] chunk = new byte[8192];
                int n;
                while ((n = input.read(chunk)) != -1) {
                    if (buffer.size() + n > 2 * 1024 * 1024) throw new IOException();
                    buffer.write(chunk, 0, n);
                }
                return buffer.toByteArray();
            }
        } finally {
            conn.disconnect();
        }
    }

    // 平台会在 end 事件中重复完整答案。只返回答案，不透传检索内容、会话或错误详情。
    private String answer(String stream) throws IOException {
        StringBuilder answer = new StringBuilder();
        for (String block : stream.split("\\r?\\n\\r?\\n")) {
            String event = "";
            StringBuilder data = new StringBuilder();
            for (String line : block.split("\\r?\\n")) {
                if (line.startsWith("event:")) event = line.substring(6).trim();
                if (line.startsWith("data:")) data.append(line.substring(5)).append('\n');
            }
            if ("error".equals(event)) throw new IOException();
            if (!"delta".equals(event) && !"end".equals(event)) continue;
            JsonNode part = json.readTree(data.toString());
            if (part.path("code").asInt(0) != 0) throw new IOException();
            String text = part.path("content").asText("");
            if ("end".equals(event) && !text.isEmpty()) answer.setLength(0);
            answer.append(text);
        }
        if (!StringUtils.hasText(answer)) throw new IOException();
        return answer.toString();
    }
}
