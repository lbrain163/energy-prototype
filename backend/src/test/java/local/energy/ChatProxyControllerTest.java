package local.energy;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.net.HttpURLConnection;
import java.nio.charset.StandardCharsets;

import static org.hamcrest.Matchers.not;
import static org.hamcrest.Matchers.containsString;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

class ChatProxyControllerTest {
    private static final String PROXY = "/api/ontology/proxy";
    private static final String HEALTH = "/api/health";
    private static final String LOGIN = "/api/auth/login";
    private static final String QA = "/api/qa/ask";
    private static final String DEVICE = "/api/apps/alarm-judge";
    private final ObjectMapper json = new ObjectMapper();
    private final ChatProxyController controller = spy(new ChatProxyController(json, "https://example.invalid",
            "tester", "private-value"));
    private MockMvc mvc;

    @BeforeEach
    void setup() throws Exception {
        doThrow(new AssertionError("Unexpected upstream request")).when(controller).open(anyString());
        mvc = MockMvcBuilders.standaloneSetup(controller).build();
    }

    private HttpURLConnection response(int status, String text) throws Exception {
        HttpURLConnection connection = mock(HttpURLConnection.class);
        when(connection.getResponseCode()).thenReturn(status);
        when(connection.getOutputStream()).thenReturn(new ByteArrayOutputStream());
        when(connection.getInputStream()).thenReturn(new ByteArrayInputStream(text.getBytes(StandardCharsets.UTF_8)));
        return connection;
    }

    private HttpURLConnection loggedIn() throws Exception {
        HttpURLConnection login = response(200, "{\"code\":0,\"data\":{\"token\":\"server-bearer\"}}");
        doReturn(login).when(controller).open(LOGIN);
        return login;
    }

    @Test
    void requestMustMatchTheExactMethodPathAndFields() throws Exception {
        for (String path : new String[]{LOGIN, QA, DEVICE, HEALTH + "?q=1", HEALTH + "/../auth/me"}) {
            mvc.perform(get(PROXY).param("path", path)).andExpect(status().isBadRequest());
        }
        mvc.perform(post(PROXY).param("path", HEALTH)).andExpect(status().isBadRequest());
        for (String body : new String[]{"{}", "{\"question\":false}", "{\"question\":\" \"}",
                "{\"question\":\"q\",\"sessionId\":123}", "{\"question\":\"q\",\"topK\":300}"}) {
            mvc.perform(post(PROXY).param("path", QA).contentType(MediaType.APPLICATION_JSON).content(body))
                    .andExpect(status().isBadRequest());
        }
        verify(controller, never()).open(anyString());
    }

    @Test
    void missingConfigurationIsExplicit() throws Exception {
        MockMvc offline = MockMvcBuilders.standaloneSetup(new ChatProxyController(json, "", "", "")).build();
        offline.perform(get(PROXY).param("path", HEALTH)).andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.message", containsString("尚未配置")));
    }

    @Test
    void credentialsStayOnServerAndHealthOmitsInternalDetails() throws Exception {
        HttpURLConnection login = loggedIn();
        HttpURLConnection health = response(200, "{\"code\":0,\"data\":{\"status\":\"UP\",\"components\":[\"private-value\"]}}");
        doReturn(health).when(controller).open(HEALTH);
        mvc.perform(get(PROXY).param("path", HEALTH).header("Authorization", "Bearer client-supplied"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.status").value("UP"))
                .andExpect(jsonPath("$.data.components").doesNotExist())
                .andExpect(content().string(not(containsString("server-bearer"))));
        verify(login).setInstanceFollowRedirects(false);
        verify(health).setInstanceFollowRedirects(false);
        verify(health).setRequestProperty("Authorization", "Bearer server-bearer");
        verify(health).setRequestMethod("GET");
        assertEquals("private-value", json.readTree(login.getOutputStream().toString()).path("password").asText());
    }

    @Test
    void redirectsAndUpstreamFailuresAreNotForwarded() throws Exception {
        doReturn(response(302, "private-value"), response(200, "{\"code\":1,\"message\":\"private-value\"}"))
                .when(controller).open(LOGIN);
        for (int i = 0; i < 2; i++) {
            mvc.perform(get(PROXY).param("path", HEALTH)).andExpect(status().isBadGateway())
                    .andExpect(content().string(not(containsString("private-value"))));
        }
        verify(controller, never()).open(HEALTH);
    }

    @Test
    void answerUsesFinalContentOnlyAndSuppressesRawErrorsAndMetadata() throws Exception {
        loggedIn();
        HttpURLConnection answer = response(200,
                "event: reasoning\ndata: {\"content\":\"private-value\"}\n\n" +
                "event: delta\ndata: {\"content\":\"hello\"}\n\n" +
                "event: end\ndata: {\"content\":\"hello world\",\"sessionId\":123}\n\n");
        doReturn(answer, response(200, "event: error\ndata: {\"message\":\"private-value\"}\n\n"))
                .when(controller).open(QA);
        mvc.perform(post(PROXY).param("path", QA).contentType(MediaType.APPLICATION_JSON)
                .content("{\"question\":\" hello \"}")).andExpect(status().isOk())
                .andExpect(content().json("{\"code\":0,\"data\":{\"answer\":\"hello world\"}}", true));
        assertEquals(json.readTree("{\"question\":\"hello\",\"topK\":5}"), json.readTree(answer.getOutputStream().toString()));
        mvc.perform(post(PROXY).param("path", QA).contentType(MediaType.APPLICATION_JSON)
                .content("{\"question\":\"hello\"}")).andExpect(status().isBadGateway())
                .andExpect(content().string(not(containsString("private-value"))));
        verify(controller, times(1)).open(LOGIN);
    }

    @Test
    void expiredTokenIsRefreshedOnce() throws Exception {
        doReturn(response(200, "{\"code\":0,\"data\":{\"token\":\"old\"}}"),
                response(200, "{\"code\":0,\"data\":{\"token\":\"new\"}}")).when(controller).open(LOGIN);
        HttpURLConnection second = response(200, "{\"code\":0,\"data\":{\"matched\":true}}");
        doReturn(response(401, ""), second).when(controller).open(DEVICE);
        mvc.perform(post(PROXY).param("path", DEVICE).contentType(MediaType.APPLICATION_JSON)
                .content("{\"device\":\"DG003\"}")).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.matched").value(true));
        verify(second).setRequestProperty("Authorization", "Bearer new");
        verify(controller, times(2)).open(LOGIN);
    }
}
