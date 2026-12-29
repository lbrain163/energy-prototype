package local.energy;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.ContentDisposition;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.util.StreamUtils;

import javax.servlet.http.Cookie;
import java.io.IOException;
import java.net.InetSocketAddress;
import java.util.Collections;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.function.Consumer;

import static java.nio.charset.StandardCharsets.UTF_8;
import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

class OpenApiProxyControllerTest {
    private static final String ROOT = "/api/ontology/open";
    private static final String FILES = ROOT + "/knowledge/files";
    private static final String DESK = ROOT + "/desk";
    private final AtomicInteger hits = new AtomicInteger();
    private final ObjectMapper json = new ObjectMapper();
    private HttpServer stub;
    private MockMvc mvc;
    private volatile HttpExchange last;
    private volatile String sent;
    private volatile String payload = "{\"code\":0,\"data\":[]}";
    private volatile String type = "application/json";
    private volatile int code = 200;
    private volatile Consumer<HttpExchange> customize = e -> {};

    @BeforeEach
    void setup() throws IOException {
        stub = HttpServer.create(new InetSocketAddress("127.0.0.1", 0), 0);
        stub.createContext("/", exchange -> {
            try {
                hits.incrementAndGet();
                sent = StreamUtils.copyToString(exchange.getRequestBody(), UTF_8);
                last = exchange;
                exchange.getResponseHeaders().add("Content-Type", type);
                exchange.getResponseHeaders().add("Set-Cookie", "untrusted=upstream");
                customize.accept(exchange);
                if (exchange.getResponseCode() == -1) {
                    exchange.sendResponseHeaders(code, 0);
                    exchange.getResponseBody().write(payload.getBytes(UTF_8));
                }
            } finally {
                exchange.close();
            }
        });
        stub.start();
        mvc = MockMvcBuilders.standaloneSetup(new OpenApiProxyController(json,
                "http://127.0.0.1:" + stub.getAddress().getPort() + "/", "test-only")).build();
    }

    @AfterEach
    void stop() {
        stub.stop(0);
    }

    private String upstreamHeader(String name) {
        return last.getRequestHeaders().getFirst(name);
    }

    private Cookie deskCookie() throws Exception {
        String cookie = mvc.perform(get(DESK).header("X-Forwarded-Prefix", "/energy"))
                .andExpect(status().isOk()).andExpect(header().string("Cache-Control", "no-store"))
                .andExpect(jsonPath("$.role").value("lead")).andExpect(jsonPath("$.actions[0]").value("request"))
                .andExpect(jsonPath("$.platformChat").value(true))
                .andReturn().getResponse().getHeader("Set-Cookie");
        assertTrue(cookie.contains("Path=/energy" + ROOT));
        return new Cookie("EnergyOpenClient", cookie.split(";")[0].split("=")[1]);
    }

    private JsonNode changeRole(Cookie cookie, String role) throws Exception {
        return json.readTree(mvc.perform(post(DESK + "/switch").contentType("application/json").cookie(cookie)
                .content(json.createObjectNode().put("role", role).toString()))
                .andExpect(status().isOk()).andExpect(jsonPath("$.role").value(role))
                .andReturn().getResponse().getContentAsByteArray());
    }

    private JsonNode act(Cookie cookie, JsonNode state, String action, String note, int expected) throws Exception {
        String body = json.createObjectNode().put("role", state.get("role").asText())
                .put("version", state.get("version").asLong()).put("action", action).put("note", note).toString();
        JsonNode result = json.readTree(mvc.perform(post(DESK + "/act").contentType("application/json")
                .cookie(cookie).content(body)).andExpect(status().is(expected))
                .andReturn().getResponse().getContentAsByteArray());
        if (expected != 200) assertTrue(result.hasNonNull("message"));
        return result;
    }

    @Test
    void deskHandoffIsCheckedOnEveryChangeAndSharedOnlyInsideOneBrowser() throws Exception {
        Cookie cookie = deskCookie();
        JsonNode first = changeRole(cookie, "lead");
        act(cookie, first, "assign", "", 403);
        act(cookie, first, "request", "跟踪处置结果", 200);
        act(cookie, first, "request", "重复提交", 409);
        JsonNode hidden = changeRole(cookie, "field");
        assertFalse(hidden.get("visible").asBoolean());
        assertTrue(hidden.get("actions").isEmpty() && hidden.get("events").isEmpty());
        act(cookie, hidden, "submit", "提前回填", 403);
        JsonNode dispatch = changeRole(cookie, "dispatch");
        assertEquals("跟踪处置结果", dispatch.at("/events/0/note").asText());
        assertEquals("requested", dispatch.get("stage").asText());
        JsonNode assigned = act(cookie, dispatch, "assign", "工程师乙", 200);
        act(cookie, assigned, "submit", "代填", 403);
        JsonNode field = changeRole(cookie, "field");
        assertTrue(field.get("visible").asBoolean());
        assertEquals("submit", field.at("/actions/0").asText());
        act(cookie, field, "submit", " ", 400);
        act(cookie, field, "submit", String.join("", Collections.nCopies(501, "测")), 400);
        act(cookie, field, "submit", "待复核", 200);
        JsonNode review = changeRole(cookie, "dispatch");
        act(cookie, review, "reject", " ", 400);
        act(cookie, review, "reject", "补充记录", 200);
        JsonNode returned = changeRole(cookie, "field");
        assertEquals("assigned", returned.get("stage").asText());
        act(cookie, returned, "submit", "记录已补充", 200);
        JsonNode done = act(cookie, changeRole(cookie, "dispatch"), "approve", "已核实", 200);
        assertEquals("closed", done.get("stage").asText());
        assertEquals(6, done.get("events").size());
        act(cookie, done, "reset", "", 403);
        mvc.perform(get(DESK).cookie(deskCookie())).andExpect(jsonPath("$.stage").value("new"))
                .andExpect(jsonPath("$.events").isEmpty());
        JsonNode reset = act(cookie, changeRole(cookie, "lead"), "reset", "", 200);
        assertEquals("new", reset.get("stage").asText());
        assertTrue(reset.get("events").isEmpty());
        assertEquals(0, hits.get());
    }

    @Test
    void deskChatRejectsSpoofedRolesStaleTabsAndForeignSessions() throws Exception {
        Cookie cookie = deskCookie();
        mvc.perform(get(ROOT + "/agents").cookie(cookie)).andExpect(status().isOk());
        String original = upstreamHeader("X-Energy-Client");
        JsonNode initial = changeRole(cookie, "lead");
        String message = json.createObjectNode().put("version", initial.get("version").asLong())
                .put("role", "lead").put("agentId", 12).put("question", "查询").toString();
        mvc.perform(post(DESK + "/switch").cookie(cookie).contentType("application/json")
                .content("{\"role\":\"admin\"}")).andExpect(status().isBadRequest());
        mvc.perform(post(DESK + "/switch").cookie(cookie).header("Sec-Fetch-Site", "cross-site")
                .contentType("application/json").content("{\"role\":\"field\"}")).andExpect(status().isForbidden());
        mvc.perform(post(DESK + "/chat").cookie(cookie).contentType("application/json")
                .content(message.replace("lead", "field"))).andExpect(status().isForbidden());
        mvc.perform(post(DESK + "/chat").cookie(cookie).contentType("application/json")
                .content(message.replace("}", ",\"sessionId\":3}"))).andExpect(status().isBadRequest());
        type = "text/event-stream";
        payload = "event: end\ndata: {\"content\":\"完成\"}\n\n";
        mvc.perform(post(DESK + "/chat").cookie(cookie).contentType("application/json").content(message))
                .andExpect(status().isOk()).andExpect(content().string(payload));
        String manager = upstreamHeader("X-Energy-Client");
        assertNotEquals(original, manager);
        assertEquals("/open/v1/agents/12/chat", last.getRequestURI().toString());
        assertEquals(json.readTree("{\"question\":\"查询\"}"), json.readTree(sent));
        changeRole(cookie, "dispatch");
        mvc.perform(post(DESK + "/chat").cookie(cookie).contentType("application/json").content(message))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.message").exists());
        assertEquals(2, hits.get());
    }

    private void assertPlatformBlocked(Cookie cookie, JsonNode desk) throws Exception {
        assertEquals(json.getNodeFactory().booleanNode(false), desk.get("platformChat"));
        String body = json.createObjectNode().put("version", desk.get("version").asLong())
                .put("role", desk.get("role").asText()).put("agentId", 12).put("question", "查询其他站点").toString();
        mvc.perform(post(DESK + "/chat").cookie(cookie).contentType("application/json").content(body))
                .andExpect(status().isForbidden()).andExpect(jsonPath("$.message").exists());
    }

    @Test
    void restrictedRolesNeverReachPlatformChatEvenAfterAssignment() throws Exception {
        Cookie cookie = deskCookie();
        assertPlatformBlocked(cookie, changeRole(cookie, "field"));
        act(cookie, changeRole(cookie, "lead"), "request", "", 200);
        JsonNode dispatch = changeRole(cookie, "dispatch");
        assertPlatformBlocked(cookie, dispatch);
        assertPlatformBlocked(cookie, act(cookie, dispatch, "assign", "", 200));
        JsonNode field = changeRole(cookie, "field");
        assertTrue(field.get("visible").asBoolean());
        assertPlatformBlocked(cookie, field);
        assertEquals(0, hits.get());
        assertTrue(changeRole(cookie, "lead").get("platformChat").asBoolean());
    }

    @Test
    void trustedCredentialsAndBrowserIdentityAreIndependent() throws Exception {
        MockHttpServletResponse res = mvc.perform(get(ROOT + "/agents")
                .header("Authorization", "Basic ignored").header("X-API-Key", "ignored")
                .header("X-Energy-Client", "ignored").header("X-Forwarded-Prefix", "/energy")
                .header("X-Forwarded-Proto", "https").param("q", "A +&/").param("category", "运维"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data").isArray())
                .andExpect(header().string("Cache-Control", "no-store")).andReturn().getResponse();
        assertEquals("/open/v1/agents?q=A%20%2B%26%2F&category=%E8%BF%90%E7%BB%B4", last.getRequestURI().toASCIIString());
        assertEquals("Bearer test-only", upstreamHeader("Authorization"));
        assertNull(upstreamHeader("X-API-Key"));
        assertNull(upstreamHeader("Cookie"));
        String client = upstreamHeader("X-Energy-Client");
        assertTrue(client.matches("[0-9a-f]{64}"));
        String cookie = res.getHeader("Set-Cookie");
        assertEquals(Collections.singletonList(cookie), res.getHeaders("Set-Cookie"));
        assertTrue(cookie.startsWith("EnergyOpenClient="));
        assertTrue(cookie.contains("HttpOnly") && cookie.contains("SameSite=Strict") && cookie.contains("Secure"));
        assertTrue(cookie.contains("Path=/energy" + ROOT));
        assertFalse(cookie.contains(client));
        assertFalse(cookie.contains("test-only"));
        Cookie saved = new Cookie("EnergyOpenClient", cookie.split(";")[0].split("=")[1]);
        mvc.perform(get(ROOT + "/sessions").cookie(saved))
                .andExpect(status().isOk()).andExpect(header().doesNotExist("Set-Cookie"));
        assertEquals("/open/v1/sessions", last.getRequestURI().toString());
        assertEquals(client, upstreamHeader("X-Energy-Client"));
        assertNull(upstreamHeader("Cookie"));
        mvc.perform(get(ROOT + "/sessions/23/messages").cookie(new Cookie("EnergyOpenClient", client)))
                .andExpect(status().isOk()).andExpect(header().exists("Set-Cookie"));
        assertEquals("/open/v1/sessions/23/messages", last.getRequestURI().toString());
        assertNotEquals(client, upstreamHeader("X-Energy-Client"));
    }

    @Test
    void onlySupportedPathsAndFieldsCanReachThePlatform() throws Exception {
        mvc.perform(get(ROOT + "/admin")).andExpect(status().isNotFound());
        mvc.perform(delete(ROOT + "/agents")).andExpect(status().isMethodNotAllowed());
        mvc.perform(get(ROOT + "/sessions").param("url", "https://example.invalid")).andExpect(status().isBadRequest());
        mvc.perform(get(ROOT + "/agents").param("q", "a", "b")).andExpect(status().isBadRequest());
        mvc.perform(get(FILES).param("spaceId", "1&admin=true")).andExpect(status().isBadRequest());
        mvc.perform(delete(FILES + "/u0")).andExpect(status().isBadRequest());
        mvc.perform(get(ROOT + "/sessions/9999999999999999999/messages")).andExpect(status().isBadRequest());
        mvc.perform(delete(FILES + "/u5").header("Sec-Fetch-Site", "cross-site")).andExpect(status().isForbidden());
        for (String body : new String[]{"{}", "{\"question\":1}", "{\"question\":\" \"}", "{\"question\":\"q\",\"model\":1}",
                "{\"question\":\"q\",\"sessionId\":-1}", "{\"question\":\"q\",\"question\":\"x\"}", "{}{}",
                "{\"question\":\"" + String.join("", Collections.nCopies(8001, "x")) + "\"}"}) {
            mvc.perform(post(ROOT + "/agents/1/chat").contentType("application/json").accept("text/event-stream").content(body))
                    .andExpect(status().isBadRequest()).andExpect(jsonPath("$.code").value(400));
        }
        mvc.perform(post(ROOT + "/agents/1/chat").contentType("application/json").accept("text/event-stream").content(new byte[65537]))
                .andExpect(status().isPayloadTooLarge()).andExpect(jsonPath("$.code").value(413));
        assertEquals(0, hits.get());
    }

    @Test
    void multipartIsRebuiltAndDownloadsAreForcedToAttachments() throws Exception {
        mvc.perform(get(ROOT + "/knowledge/spaces")).andExpect(status().isOk());
        assertEquals("/open/v1/knowledge/spaces", last.getRequestURI().toString());
        mvc.perform(get(FILES).param("spaceId", "3").param("q", "a#b")).andExpect(status().isOk());
        assertEquals("/open/v1/knowledge/files?q=a%23b&spaceId=3", last.getRequestURI().toString());
        mvc.perform(multipart(FILES).file(new MockMultipartFile("file", "知识.md", "text/html", "内容".getBytes(UTF_8)))
                .param("spaceId", "3")).andExpect(status().isOk());
        assertEquals("POST", last.getRequestMethod());
        assertTrue(upstreamHeader("Content-Type").startsWith("multipart/form-data;"));
        assertTrue(sent.contains("filename=\"知识.md\""));
        assertTrue(sent.contains("name=\"spaceId\"") && sent.contains("\r\n\r\n3\r\n"));
        assertTrue(sent.contains("内容") && !sent.contains("text/html"));

        type = "application/octet-stream";
        payload = "原文";
        customize = e -> e.getResponseHeaders().add("Content-Disposition", "inline; filename*=UTF-8''%E7%9F%A5.md");
        MockHttpServletResponse download = mvc.perform(get(FILES + "/u19/download"))
                .andExpect(status().isOk()).andExpect(content().bytes(payload.getBytes(UTF_8)))
                .andReturn().getResponse();
        assertEquals("/open/v1/knowledge/files/u19/download", last.getRequestURI().toString());
        assertEquals("application/octet-stream, application/json", upstreamHeader("Accept"));
        ContentDisposition disposition = ContentDisposition.parse(download.getHeader("Content-Disposition"));
        assertTrue(disposition.isAttachment());
        assertEquals("知.md", disposition.getFilename());
        type = "application/json";
        payload = "{\"code\":0}";
        mvc.perform(delete(FILES + "/u19")).andExpect(status().isOk())
                .andExpect(header().doesNotExist("Content-Disposition"));
        assertEquals("DELETE", last.getRequestMethod());
        assertEquals("/open/v1/knowledge/files/u19", last.getRequestURI().toString());
    }

    @Test
    void invalidUploadsNeverReachPlatform() throws Exception {
        for (String name : new String[]{"../note.md", "a.exe", "a\r\nb.md", "c:\\a.pdf", ".private.csv"}) {
            mvc.perform(multipart(FILES).file(new MockMultipartFile("file", name, null, new byte[]{1}))
                    .param("spaceId", "1")).andExpect(status().isBadRequest());
        }
        mvc.perform(multipart(FILES).file(new MockMultipartFile("file", "large.pdf", null, new byte[5242881]))
                .param("spaceId", "2")).andExpect(status().isPayloadTooLarge());
        mvc.perform(multipart(FILES).file(new MockMultipartFile("file", "data.pdf", null, new byte[]{1})))
                .andExpect(status().isBadRequest());
        assertEquals(0, hits.get());
    }

    @Test
    void forwardsJsonErrorsButNeverFollowsRedirectsOrServesHtml() throws Exception {
        code = 403;
        payload = "{\"code\":403,\"message\":\"无权访问\"}";
        mvc.perform(get(FILES + "/9/download")).andExpect(status().isForbidden())
                .andExpect(jsonPath("$.message").value("无权访问"));
        code = 302;
        customize = e -> e.getResponseHeaders().add("Location", "/admin");
        mvc.perform(get(ROOT + "/sessions")).andExpect(status().isBadGateway())
                .andExpect(header().doesNotExist("Location"));
        assertEquals(2, hits.get());
        code = 200;
        type = "text/html";
        payload = "private debug log";
        mvc.perform(get(ROOT + "/sessions")).andExpect(status().isBadGateway())
                .andExpect(jsonPath("$.message").value("本体平台连接失败"));
        MockMvc offline = MockMvcBuilders.standaloneSetup(new OpenApiProxyController(json, "", "")).build();
        offline.perform(get(ROOT + "/agents")).andExpect(status().isServiceUnavailable());
        assertEquals(3, hits.get());
    }

    @Test
    void forwardsSseBeforeUpstreamFinishesAndSendsOnlyValidatedFields() throws Exception {
        String first = "event: start\ndata: {\"sessionId\":3}\n\n";
        String lastEvent = "event: end\ndata: {\"content\":\"完成\"}\n\n";
        type = "text/event-stream; charset=utf-8";
        CountDownLatch flushed = new CountDownLatch(1);
        customize = exchange -> {
            try {
                exchange.sendResponseHeaders(200, 0);
                exchange.getResponseBody().write(first.getBytes(UTF_8));
                exchange.getResponseBody().flush();
                if (flushed.await(5, TimeUnit.SECONDS)) exchange.getResponseBody().write(lastEvent.getBytes(UTF_8));
            } catch (Exception e) {
                throw new AssertionError(e);
            }
        };
        MockHttpServletResponse response = new MockHttpServletResponse() {
            @Override public void flushBuffer() {
                super.flushBuffer();
                flushed.countDown();
            }
        };
        OpenApiProxyController direct = new OpenApiProxyController(json,
                "http://127.0.0.1:" + stub.getAddress().getPort(), "test-only");
        MockHttpServletRequest request = new MockHttpServletRequest("POST", ROOT + "/agents/4/chat");
        request.setContent("{\"question\":\" 问题 \",\"sessionId\":\"3\"}".getBytes(UTF_8));
        direct.chat("4", request, response);
        assertEquals("/open/v1/agents/4/chat", last.getRequestURI().toString());
        assertEquals(json.readTree("{\"question\":\"问题\",\"sessionId\":3}"), json.readTree(sent));
        assertEquals("text/event-stream, application/json", upstreamHeader("Accept"));
        assertEquals("no", response.getHeader("X-Accel-Buffering"));
        assertEquals(first + lastEvent, response.getContentAsString());
    }
}
