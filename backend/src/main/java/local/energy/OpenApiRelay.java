package local.energy;

import org.springframework.http.*;
import org.springframework.http.client.ClientHttpResponse;
import org.springframework.http.client.SimpleClientHttpRequestFactory;
import org.springframework.util.MultiValueMap;
import org.springframework.util.StreamUtils;
import org.springframework.web.client.DefaultResponseErrorHandler;
import org.springframework.web.client.RestClientException;
import org.springframework.web.client.RestTemplate;
import org.springframework.web.server.ResponseStatusException;

import javax.servlet.http.Cookie;
import javax.servlet.http.HttpServletRequest;
import javax.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.math.BigInteger;
import java.net.HttpURLConnection;
import java.net.URI;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.util.Arrays;
import java.util.Base64;
import java.util.Collections;

import static java.nio.charset.StandardCharsets.UTF_8;
import static org.springframework.http.MediaType.*;

/** 只连接已配置的本体平台。浏览器身份和平台凭据分开处理。 */
final class OpenApiRelay {
    private static final String COOKIE = "EnergyOpenClient";
    private static final SecureRandom RANDOM = new SecureRandom();
    private final RestTemplate upstream;
    private final String base;
    private final String key;

    OpenApiRelay(String base, String key) {
        this.base = base.trim().replaceAll("/+$", "");
        this.key = key.trim();
        SimpleClientHttpRequestFactory factory = new SimpleClientHttpRequestFactory() {
            @Override
            protected void prepareConnection(HttpURLConnection connection, String method) throws IOException {
                super.prepareConnection(connection, method);
                connection.setInstanceFollowRedirects(false);
            }
        };
        factory.setConnectTimeout(8000);
        factory.setReadTimeout(120000);
        factory.setBufferRequestBody(false);
        upstream = new RestTemplate(factory);
        // 4xx 也走下面的响应类型检查，保留平台返回的状态和业务消息。
        upstream.setErrorHandler(new DefaultResponseErrorHandler() {
            @Override public boolean hasError(ClientHttpResponse response) { return false; }
        });
    }

    static String browserId(HttpServletRequest req, HttpServletResponse res) {
        res.setHeader("Cache-Control", "no-store");
        res.setHeader("X-Content-Type-Options", "nosniff");
        HttpMethod method = HttpMethod.resolve(req.getMethod());
        if (method != HttpMethod.GET && method != HttpMethod.POST && method != HttpMethod.DELETE) {
            throw new ResponseStatusException(HttpStatus.METHOD_NOT_ALLOWED, "不支持的请求方式");
        }
        String site = req.getHeader("Sec-Fetch-Site");
        if (site != null && !"same-origin".equals(site) && !"none".equals(site)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "不允许跨站访问");
        }
        return clientId(req, res);
    }

    void send(HttpServletRequest req, HttpServletResponse res, String path, MediaType accept, Object payload) {
        String browser = browserId(req, res);
        send(HttpMethod.valueOf(req.getMethod()), res, path, accept, payload, browser);
    }

    // 工作台按岗位独立关联上游历史，避免进入原版会话列表。岗位已经服务端校验。
    void sendDeskChat(HttpServletResponse res, long agent, Object payload, String browser, String role) {
        send(HttpMethod.POST, res, "/agents/" + agent + "/chat", TEXT_EVENT_STREAM, payload,
                digest("desk/" + role + "/" + browser));
    }

    private void send(HttpMethod method, HttpServletResponse res, String path, MediaType accept, Object payload,
                      String client) {
        if (key.isEmpty() || !(base.startsWith("https://") || base.startsWith("http://"))) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE, "服务端尚未配置本体平台 OpenAPI");
        }
        HttpHeaders headers = new HttpHeaders();
        headers.setBearerAuth(key);
        headers.set("X-Energy-Client", client);
        headers.setAccept(APPLICATION_JSON.equals(accept) ? Collections.singletonList(accept)
                : Arrays.asList(accept, APPLICATION_JSON));
        if (payload != null) {
            headers.setContentType(payload instanceof MultiValueMap ? MULTIPART_FORM_DATA : APPLICATION_JSON);
        }
        try {
            URI uri = URI.create(base + "/open/v1" + path);
            upstream.execute(uri, method, upstream.httpEntityCallback(new HttpEntity<>(payload, headers)), source -> {
                transfer(source, res, accept);
                return null;
            });
        } catch (RestClientException | IllegalArgumentException e) {
            // 不回显连接地址、认证头或底层异常。流已经开始时只能关闭连接。
            if (!res.isCommitted()) {
                res.resetBuffer();
                throw new ResponseStatusException(HttpStatus.BAD_GATEWAY, "本体平台连接失败");
            }
        }
    }

    private static void transfer(ClientHttpResponse source, HttpServletResponse target, MediaType expected)
            throws IOException {
        int status = source.getRawStatusCode();
        MediaType type = source.getHeaders().getContentType();
        if (status < 200 || (status >= 300 && status < 400) || status >= 600) throw new IOException();
        if (status == 204) {
            target.setStatus(status);
            return;
        }
        if (status >= 400) expected = APPLICATION_JSON;
        if (!expected.includes(type)) throw new IOException();
        target.setStatus(status);
        if (APPLICATION_OCTET_STREAM.equals(expected)) {
            String name = source.getHeaders().getContentDisposition().getFilename();
            if (name == null || name.length() > 255 || name.matches(".*[\\p{Cc}/\\\\].*")) name = "download";
            target.setHeader(HttpHeaders.CONTENT_DISPOSITION,
                    ContentDisposition.attachment().filename(name, UTF_8).build().toString());
            target.setContentType(APPLICATION_OCTET_STREAM_VALUE);
        } else {
            target.setContentType(expected.toString() + ";charset=UTF-8");
        }
        InputStream input = source.getBody();
        OutputStream output = target.getOutputStream();
        if (!TEXT_EVENT_STREAM.equals(expected)) {
            StreamUtils.copy(input, output);
            return;
        }
        target.setHeader("X-Accel-Buffering", "no");
        byte[] buffer = new byte[8192];
        int n;
        while ((n = input.read(buffer)) != -1) {
            output.write(buffer, 0, n);
            target.flushBuffer();
        }
    }

    private static String clientId(HttpServletRequest req, HttpServletResponse res) {
        String token = null;
        if (req.getCookies() != null) {
            for (Cookie cookie : req.getCookies()) {
                if (COOKIE.equals(cookie.getName()) && cookie.getValue().matches("[A-Za-z0-9_-]{43}")) {
                    token = cookie.getValue();
                    break;
                }
            }
        }
        if (token == null) {
            byte[] bytes = new byte[32];
            RANDOM.nextBytes(bytes);
            token = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
            String prefix = "/energy".equals(req.getHeader("X-Forwarded-Prefix")) ? "/energy" : "";
            ResponseCookie cookie = ResponseCookie.from(COOKIE, token).httpOnly(true).sameSite("Strict")
                    .path(prefix + OpenApiProxyController.PREFIX).maxAge(365L * 86400)
                    .secure(req.isSecure() || "https".equalsIgnoreCase(req.getHeader("X-Forwarded-Proto"))).build();
            res.addHeader(HttpHeaders.SET_COOKIE, cookie.toString());
        }
        // 平台只能看到摘要，拿到平台标识也无法直接把它当作浏览器凭据使用。
        return digest(token);
    }

    private static String digest(String token) {
        try {
            byte[] digest = MessageDigest.getInstance("SHA-256").digest(token.getBytes(UTF_8));
            return String.format("%064x", new BigInteger(1, digest));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }
}
