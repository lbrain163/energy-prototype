package local.energy;

import com.fasterxml.jackson.databind.DeserializationFeature;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.util.LinkedMultiValueMap;
import org.springframework.util.MultiValueMap;
import org.springframework.util.StreamUtils;
import org.springframework.util.StringUtils;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MaxUploadSizeExceededException;
import org.springframework.web.multipart.MultipartException;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.multipart.MultipartHttpServletRequest;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.util.UriUtils;

import javax.servlet.http.HttpServletRequest;
import javax.servlet.http.HttpServletResponse;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.Map;
import java.util.StringJoiner;
import java.util.regex.Pattern;

import static org.springframework.http.MediaType.*;

/** 只暴露演示需要的 OpenAPI。请求路径、查询字段和请求体均由服务端重新构造。 */
@RestController
@RequestMapping(OpenApiProxyController.PREFIX)
public class OpenApiProxyController {
    static final String PREFIX = "/api/ontology/open";
    private static final int MAX_FILE = 5 * 1024 * 1024;
    private static final int MAX_CHAT_JSON = 64 * 1024;
    private static final Pattern FILENAME = Pattern.compile(
            "(?i)(?![. ])[^\\\\/<>:\"|?*\\p{Cc}\\p{Cf}]+\\.(txt|md|csv|pdf|docx|xlsx|pptx)");
    private final ObjectMapper json;
    private final OpenApiRelay relay;
    private final DeskSessions desks = new DeskSessions();

    public OpenApiProxyController(ObjectMapper json, @Value("${ontology.base:}") String base,
                                  @Value("${ontology.open-api-key:}") String key) {
        this.json = json;
        this.relay = new OpenApiRelay(base, key);
    }

    @GetMapping("/agents")
    public void agents(HttpServletRequest req, HttpServletResponse res) {
        relay.send(req, res, "/agents" + query(req, "category", 256), APPLICATION_JSON, null);
    }

    @GetMapping("/sessions")
    public void sessions(HttpServletRequest req, HttpServletResponse res) {
        only(req);
        relay.send(req, res, "/sessions", APPLICATION_JSON, null);
    }

    @GetMapping("/sessions/{id}/messages")
    public void messages(@PathVariable String id, HttpServletRequest req, HttpServletResponse res) {
        only(req);
        relay.send(req, res, "/sessions/" + positiveId(id) + "/messages", APPLICATION_JSON, null);
    }

    @PostMapping(value = "/agents/{id}/chat", consumes = APPLICATION_JSON_VALUE)
    public void chat(@PathVariable String id, HttpServletRequest req, HttpServletResponse res) throws IOException {
        JsonNode body = readJson(req);
        require(body.size() == (body.has("sessionId") ? 2 : 1));
        ObjectNode payload = questionOnly(body);
        if (body.hasNonNull("sessionId")) {
            payload.put("sessionId", Long.parseLong(positiveId(body.get("sessionId").asText())));
        }
        relay.send(req, res, "/agents/" + positiveId(id) + "/chat", TEXT_EVENT_STREAM, payload);
    }

    @GetMapping("/desk")
    public Map<String, Object> desk(HttpServletRequest req, HttpServletResponse res) {
        only(req);
        return desks.snapshot(OpenApiRelay.browserId(req, res));
    }

    @PostMapping(value = "/desk/switch", consumes = APPLICATION_JSON_VALUE)
    public Map<String, Object> switchDesk(HttpServletRequest req, HttpServletResponse res) throws IOException {
        JsonNode body = readJson(req);
        require(body.size() == 1 && body.path("role").isTextual());
        return desks.switchTo(OpenApiRelay.browserId(req, res), body.get("role").textValue());
    }

    @PostMapping(value = "/desk/act", consumes = APPLICATION_JSON_VALUE)
    public Map<String, Object> act(HttpServletRequest req, HttpServletResponse res) throws IOException {
        JsonNode body = readJson(req);
        require(body.size() == (body.has("note") ? 4 : 3) && body.path("role").isTextual()
                && body.path("action").isTextual() && (!body.has("note") || body.get("note").isTextual()));
        return desks.act(OpenApiRelay.browserId(req, res), body.get("role").textValue(),
                positiveNumber(body.path("version")), body.get("action").textValue(), body.path("note").asText(""));
    }

    @PostMapping(value = "/desk/chat", consumes = APPLICATION_JSON_VALUE)
    public void deskChat(HttpServletRequest req, HttpServletResponse res) throws IOException {
        JsonNode body = readJson(req);
        require(body.size() == 4 && body.path("role").isTextual());
        String role = body.get("role").textValue();
        String browser = OpenApiRelay.browserId(req, res);
        desks.checkChat(browser, role, positiveNumber(body.path("version")));
        // 不接受 sessionId，避免复用原版或其他岗位的会话。
        relay.sendDeskChat(res, positiveNumber(body.path("agentId")), questionOnly(body), browser, role);
    }

    private JsonNode readJson(HttpServletRequest req) throws IOException {
        only(req);
        // 按实际字节数限制分块请求，先限制大小再解析 JSON。
        ByteArrayOutputStream bytes = new ByteArrayOutputStream();
        StreamUtils.copyRange(req.getInputStream(), bytes, 0, MAX_CHAT_JSON);
        if (bytes.size() > MAX_CHAT_JSON) {
            throw new ResponseStatusException(HttpStatus.PAYLOAD_TOO_LARGE, "请求过大，请缩短内容");
        }
        JsonNode body = json.reader().with(DeserializationFeature.FAIL_ON_TRAILING_TOKENS,
                DeserializationFeature.FAIL_ON_READING_DUP_TREE_KEY).readTree(bytes.toByteArray());
        require(body != null && body.isObject());
        return body;
    }

    private ObjectNode questionOnly(JsonNode body) {
        String question = body.path("question").textValue();
        require(StringUtils.hasText(question) && question.length() <= 8000);
        return json.createObjectNode().put("question", question.trim());
    }

    private static long positiveNumber(JsonNode node) {
        require(node.isIntegralNumber() && node.canConvertToLong() && node.longValue() > 0);
        return node.longValue();
    }

    @GetMapping("/knowledge/spaces")
    public void spaces(HttpServletRequest req, HttpServletResponse res) {
        only(req);
        relay.send(req, res, "/knowledge/spaces", APPLICATION_JSON, null);
    }

    @GetMapping("/knowledge/files")
    public void files(HttpServletRequest req, HttpServletResponse res) {
        relay.send(req, res, "/knowledge/files" + query(req, "spaceId", 128), APPLICATION_JSON, null);
    }

    @PostMapping(value = "/knowledge/files", consumes = MULTIPART_FORM_DATA_VALUE)
    public void upload(MultipartHttpServletRequest req, HttpServletResponse res) {
        only(req, "spaceId");
        require(req.getFileMap().size() == 1 && req.getFiles("file").size() == 1);
        MultipartFile file = req.getFile("file");
        require(file != null && !file.isEmpty());
        if (file.getSize() > MAX_FILE) throw new MaxUploadSizeExceededException(MAX_FILE);
        String name = file.getOriginalFilename();
        require(name != null && name.length() <= 180 && FILENAME.matcher(name).matches());
        MultiValueMap<String, Object> form = new LinkedMultiValueMap<>();
        form.add("spaceId", positiveId(req.getParameter("spaceId")));
        form.add("file", file.getResource());
        relay.send(req, res, "/knowledge/files", APPLICATION_JSON, form);
    }

    @GetMapping("/knowledge/files/{id}/download")
    public void download(@PathVariable String id, HttpServletRequest req, HttpServletResponse res) {
        only(req);
        relay.send(req, res, "/knowledge/files/" + fileId(id) + "/download", APPLICATION_OCTET_STREAM, null);
    }

    @DeleteMapping("/knowledge/files/{id}")
    public void delete(@PathVariable String id, HttpServletRequest req, HttpServletResponse res) {
        only(req);
        relay.send(req, res, "/knowledge/files/" + fileId(id), APPLICATION_JSON, null);
    }

    private static String positiveId(String value) {
        require(value != null && value.matches("[1-9][0-9]{0,18}") && Long.parseLong(value) > 0);
        return value;
    }

    private static String fileId(String value) {
        positiveId(value.startsWith("u") ? value.substring(1) : value);
        return value;
    }

    private static String query(HttpServletRequest req, String filter, int limit) {
        only(req, "q", filter);
        StringJoiner params = new StringJoiner("&", "?", "").setEmptyValue("");
        for (String key : new String[]{"q", filter}) {
            String value = req.getParameter(key);
            if (!StringUtils.hasText(value)) continue;
            require(value.length() <= ("q".equals(key) ? limit : 64));
            if ("spaceId".equals(key)) positiveId(value);
            params.add(key + "=" + UriUtils.encode(value, StandardCharsets.UTF_8));
        }
        return params.toString();
    }

    private static void only(HttpServletRequest req, String... permitted) {
        for (Map.Entry<String, String[]> entry : req.getParameterMap().entrySet()) {
            require(Arrays.asList(permitted).contains(entry.getKey()) && entry.getValue().length == 1);
        }
    }

    private static void require(boolean condition) {
        if (!condition) throw new IllegalArgumentException();
    }

    @ExceptionHandler(ResponseStatusException.class)
    public ResponseEntity<ObjectNode> unavailable(ResponseStatusException e) {
        return error(e.getRawStatusCode(), e.getReason());
    }

    @ExceptionHandler({IllegalArgumentException.class, IOException.class, MultipartException.class})
    public ResponseEntity<ObjectNode> invalid(Exception e) {
        boolean large = e instanceof MaxUploadSizeExceededException;
        return large ? error(413, "请求过大，单个文件最大 5 MiB") : error(400, "请求参数或文件格式不正确");
    }

    private ResponseEntity<ObjectNode> error(int status, String message) {
        // 聊天客户端只声明接收 SSE，流开始之前的错误仍以 JSON 返回。
        return ResponseEntity.status(status).contentType(APPLICATION_JSON).header("Cache-Control", "no-store")
                .body(json.createObjectNode().put("code", status).put("message", message));
    }
}
