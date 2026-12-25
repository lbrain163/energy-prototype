package local.energy;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;

import java.nio.file.Path;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;
import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest
@AutoConfigureMockMvc
class ApiControllerTest {
    private static final String LIST = "/api/records/sample";
    private static final String BATCH = "/api/batch/sample";
    @TempDir static Path directory;
    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;
    @Autowired DemoStore store;
    @Autowired JdbcTemplate db;

    @DynamicPropertySource
    static void isolatedFiles(DynamicPropertyRegistry properties) {
        properties.add("energy.db", () -> directory.resolve("测试 demo.sqlite").toString());
        properties.add("energy.catalog", () -> "src/test/resources/sample.json");
    }

    @BeforeEach
    void clean() {
        store.reset();
    }

    @Test
    void everyTableAndColumnHasADescriptionAndTheOriginalViewsStillWork() {
        assertEquals(3, db.queryForObject("PRAGMA user_version",Integer.class));
        assertEquals(0, db.queryForObject("SELECT count(*) FROM sqlite_master WHERE type='table' " +
                "AND name NOT GLOB 'sqlite_*' AND name NOT GLOB 'oss_*'",Integer.class));
        assertEquals(26, db.queryForObject("SELECT count(*) FROM v_table_comments",Integer.class));
        assertEquals(128, db.queryForObject("SELECT count(*) FROM v_column_comments",Integer.class));
        assertEquals(0, db.queryForObject("SELECT count(*) FROM v_column_comments c " +
                "LEFT JOIN pragma_table_info(c.table_name) p ON p.cid=c.position-1 " +
                "WHERE p.name IS NOT c.column_name OR length(trim(c.column_comment))=0",Integer.class));
        assertEquals("当前业务记录及来源页面",db.queryForObject(
                "SELECT table_comment FROM v_table_comments WHERE table_name='oss_records'",String.class));
        assertEquals("页面名称",db.queryForObject("SELECT column_comment FROM v_column_comments " +
                "WHERE table_name='oss_records' AND column_name='page_name'", String.class));
        assertTrue(db.queryForObject("SELECT sql FROM sqlite_master WHERE name='oss_records'",String.class)
                .contains("/* 页面名称 */"));
        assertEquals(4,db.queryForObject("SELECT count(*) FROM v_sample",Integer.class));
        assertTrue(db.queryForList("PRAGMA foreign_key_check").isEmpty());
    }

    @Test
    void browseAndChangeHistorySurviveReset() throws Exception {
        long start = store.stats().get("logCount").asLong();
        mvc.perform(post("/api/events").contentType(MediaType.APPLICATION_JSON)
                .content("{\"pageId\":\"sample\",\"client\":\"html\",\"action\":\"visit\"}"))
                .andExpect(status().isOk());
        mvc.perform(get(LIST).header("X-Demo-Client","vue").param("q","华南")).andExpect(status().isOk());
        mvc.perform(get(LIST + "/1").header("X-Demo-Client","vue")).andExpect(status().isOk());
        mvc.perform(put(LIST + "/1").contentType(MediaType.APPLICATION_JSON)
                .header("X-Demo-Client","html").content("{\"count\":15,\"status\":\"正常\"}"))
                .andExpect(status().isOk());
        assertEquals(15, db.queryForObject("SELECT count FROM v_sample WHERE id='1'",Integer.class));
        assertEquals(1, db.queryForObject("SELECT count(*) FROM oss_operation_changes WHERE log_id=(SELECT max(id) FROM oss_operation_log)",Integer.class));
        assertEquals("10", db.queryForObject("SELECT old_value FROM v_record_changes ORDER BY id DESC LIMIT 1",String.class));
        mvc.perform(post("/api/reset").header("X-Demo-Client","hub")).andExpect(status().isOk());
        mvc.perform(get("/api/stats")).andExpect(jsonPath("$.operations").value(0))
                .andExpect(jsonPath("$.logCount").value((int)start+5));
        mvc.perform(get("/api/logs").param("client","vue").param("action","query").param("pageId","sample"))
                .andExpect(jsonPath("$.items[0].result_count").value(3))
                .andExpect(jsonPath("$.items[0].route").value("#/sample"));
        mvc.perform(get("/api/logs").param("size","0")).andExpect(status().isBadRequest());
        mvc.perform(post("/api/events").contentType(MediaType.APPLICATION_JSON)
                .content("{\"pageId\":\"sample\",\"action\":\"delete\"}")).andExpect(status().isBadRequest());
        assertEquals(start+5,store.stats().get("logCount").asLong());
    }

    @Test
    void imageLivesInAttachmentTableOnlyAndNewFieldsAppearInView() {
        String data = "data:image/png;base64,SGVsbG8=";
        store.create("sample",json.createObjectNode().put("id","img").put("效果图",data).put("新的列","0042"));
        assertEquals(5,db.queryForObject("SELECT byte_count FROM oss_attachments",Integer.class));
        assertEquals(data,store.record("sample","img").get("效果图").asText());
        assertEquals("0042",db.queryForObject("SELECT 新的列 FROM v_sample WHERE id='img'",String.class));
        assertEquals(0,db.queryForObject("SELECT count(*) FROM oss_operation_changes WHERE new_value LIKE 'data:image%'",Integer.class));
        assertTrue(db.queryForList("PRAGMA foreign_key_check").isEmpty());
        store.remove("sample","img");
        assertEquals(0,db.queryForObject("SELECT count(*) FROM oss_attachments",Integer.class));
        assertEquals(0,db.queryForObject("SELECT count(*) FROM oss_record_fields WHERE record_id='img'",Integer.class));
    }

    @Test
    void catalogAndPages() throws Exception {
        mvc.perform(get("/api/health")).andExpect(status().isOk()).andExpect(jsonPath("$.ok").value(true));
        mvc.perform(get("/api/catalog")).andExpect(status().isOk())
                .andExpect(jsonPath("$.records").doesNotExist())
                .andExpect(jsonPath("$.menus[0].name").value("列表"))
                .andExpect(jsonPath("$.dicts.status[1]").value("停用"));
        mvc.perform(get("/api/records/empty")).andExpect(status().isOk()).andExpect(jsonPath("$.total").value(0));
        mvc.perform(get("/api/records/unknown")).andExpect(status().isNotFound());
        mvc.perform(get(LIST + "/missing")).andExpect(status().isNotFound());
        mvc.perform(get("/src/test/resources/sample.json")).andExpect(status().isNotFound());
    }

    @Test
    void filtersSortAndPagination() throws Exception {
        mvc.perform(get(LIST).param("q", "华南").param("filters", "{\"status\":\"正\"}")
                        .param("sort", "count").param("size", "1"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.total").value(2))
                .andExpect(jsonPath("$.items.length()").value(1)).andExpect(jsonPath("$.items[0].id").value("2"));
        mvc.perform(get(LIST).param("sort", "count").param("order", "desc").param("page", "2").param("size", "1"))
                .andExpect(jsonPath("$.items[0].id").value("3"));
        mvc.perform(get(LIST).param("q", "南-a")).andExpect(jsonPath("$.total").value(1));
        mvc.perform(get(LIST).param("page", "2147483647")).andExpect(jsonPath("$.items").isEmpty());
    }

    @Test
    void exactFiltersCombineWithKeywordAndSubstringFilters() throws Exception {
        mvc.perform(get(LIST).param("exact", "{\"status\":\"正\"}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.total").value(0));
        mvc.perform(get(LIST).param("filters", "{\"status\":\"正\"}"))
                .andExpect(jsonPath("$.total").value(3));
        mvc.perform(get(LIST).param("exact", "{\"status\":\"正常\",\"count\":\"2\"}")
                        .param("filters", "{\"name\":\"华南\"}").param("q", "南-b"))
                .andExpect(jsonPath("$.total").value(1)).andExpect(jsonPath("$.items[0].id").value("2"));
        mvc.perform(get(LIST).param("exact", "{\"name\":\"华南-b\"}"))
                .andExpect(jsonPath("$.total").value(0));
        mvc.perform(get(LIST).param("exact", "{\"name\":\"华南-B\"}").param("filters", "{\"status\":\"停\"}"))
                .andExpect(jsonPath("$.total").value(0));
        mvc.perform(get(LIST).param("exact", "{\"status\":null,\"name\":\"\"}"))
                .andExpect(jsonPath("$.total").value(4));
        for (String input : new String[]{"[1]", "{", "{\"status\":[\"正常\"]}"}) {
            mvc.perform(get(LIST).param("exact", input)).andExpect(status().isBadRequest());
        }
    }

    @Test
    void batchPreservesCreateOrderAndAppliesPartialUpdatesAndDeletes() throws Exception {
        String changes = "{\"create\":[{\"id\":\"a\",\"name\":\"甲\"},{\"name\":\"乙\"}],"
                + "\"update\":[{\"id\":\"2\",\"count\":17}],\"delete\":[\"1\"]}";
        mvc.perform(post(BATCH).contentType(MediaType.APPLICATION_JSON).content(changes))
                .andExpect(status().isOk()).andExpect(jsonPath("$.ok").value(true));
        mvc.perform(get(LIST)).andExpect(jsonPath("$.total").value(5))
                .andExpect(jsonPath("$.items[0].id").value("a"))
                .andExpect(jsonPath("$.items[1].name").value("乙"))
                .andExpect(jsonPath("$.items[1].id").isNotEmpty())
                .andExpect(jsonPath("$.items[2].name").value("华南-B"))
                .andExpect(jsonPath("$.items[2].count").value(17));
        mvc.perform(get(LIST + "/1")).andExpect(status().isNotFound());
        mvc.perform(get("/api/stats")).andExpect(jsonPath("$.operations").value(4));
    }

    @Test
    void failedBatchRollsBackRecordsAndLogsIncludingEarlierDeletes() throws Exception {
        String changes = "{\"create\":[{\"id\":\"new\",\"name\":\"新增\"}],"
                + "\"update\":[{\"id\":\"2\",\"count\":99}],\"delete\":[\"1\",\"missing\"]}";
        mvc.perform(post(BATCH).contentType(MediaType.APPLICATION_JSON).content(changes))
                .andExpect(status().isNotFound());
        mvc.perform(get(LIST + "/new")).andExpect(status().isNotFound());
        mvc.perform(get(LIST + "/2")).andExpect(jsonPath("$.count").value(2));
        mvc.perform(get(LIST + "/1")).andExpect(status().isOk());
        mvc.perform(post(BATCH).contentType(MediaType.APPLICATION_JSON)
                        .content("{\"create\":[{\"id\":\"1\",\"name\":\"已存在\"},{\"name\":\"先创建\"}]}"))
                .andExpect(status().isConflict());
        mvc.perform(get("/api/stats")).andExpect(jsonPath("$.total").value(4))
                .andExpect(jsonPath("$.operations").value(0));
    }

    @Test
    void batchValidatesShapeAndCombinedOperationLimit() throws Exception {
        for (String input : new String[]{"{}", "{\"update\":[]}", "{\"delete\":null}", "{\"delete\":[1]}",
                "{\"create\":{}}", "{\"create\":[1]}", "{\"update\":[{\"name\":\"缺少 ID\"}]}",
                "{\"update\":[{\"id\":\"1\",\"nested\":{}}]}", "{\"delete\":[\"1\"],\"typo\":[]}"}) {
            mvc.perform(post(BATCH).contentType(MediaType.APPLICATION_JSON).content(input))
                    .andExpect(status().isBadRequest());
        }
        ObjectNode batch = json.createObjectNode();
        ArrayNode creates = batch.putArray("create");
        for (int i = 0; i < 500; i++) creates.addObject().put("name", "新记录" + i);
        batch.putArray("delete").add("1");
        mvc.perform(post(BATCH).contentType(MediaType.APPLICATION_JSON).content(batch.toString()))
                .andExpect(status().isBadRequest());
        mvc.perform(get("/api/stats")).andExpect(jsonPath("$.operations").value(0));
        batch.remove("delete");
        mvc.perform(post(BATCH).contentType(MediaType.APPLICATION_JSON).content(batch.toString()))
                .andExpect(status().isOk());
        mvc.perform(get(LIST).param("size", "500")).andExpect(jsonPath("$.total").value(504))
                .andExpect(jsonPath("$.items[0].name").value("新记录0"))
                .andExpect(jsonPath("$.items[499].name").value("新记录499"));
        mvc.perform(get("/api/stats")).andExpect(jsonPath("$.operations").value(500));
    }

    @Test
    void createsUpdatesDeletesAndResets() throws Exception {
        String result = mvc.perform(post(LIST).contentType(MediaType.APPLICATION_JSON).content("{\"name\":\"演示\"}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.id").isNotEmpty())
                .andReturn().getResponse().getContentAsString();
        String id = json.readTree(result).path("id").asText();
        mvc.perform(get(LIST)).andExpect(jsonPath("$.items[0].id").value(id));
        mvc.perform(put(LIST + "/" + id).contentType(MediaType.APPLICATION_JSON).content("{\"count\":17}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.name").value("演示"));
        mvc.perform(get(LIST + "/" + id)).andExpect(jsonPath("$.count").value(17));
        mvc.perform(delete(LIST + "/1")).andExpect(status().isOk());
        mvc.perform(get(LIST + "/1")).andExpect(status().isNotFound());
        mvc.perform(get("/api/stats")).andExpect(jsonPath("$.counts.sample").value(4))
                .andExpect(jsonPath("$.counts.empty").value(0)).andExpect(jsonPath("$.operations").value(3));
        mvc.perform(post("/api/reset")).andExpect(status().isOk());
        mvc.perform(get("/api/stats")).andExpect(jsonPath("$.operations").value(0));
        mvc.perform(get(LIST)).andExpect(jsonPath("$.items[0].id").value("1"));
        mvc.perform(get(LIST + "/" + id)).andExpect(status().isNotFound());
    }

    @Test
    void rejectsInvalidRequestsWithoutChangingData() throws Exception {
        mvc.perform(get(LIST).param("filters", "[]")).andExpect(status().isBadRequest());
        mvc.perform(get(LIST).param("filters", "{")).andExpect(status().isBadRequest());
        mvc.perform(get(LIST).param("size", "0")).andExpect(status().isBadRequest());
        mvc.perform(get(LIST).param("page", "NaN")).andExpect(status().isBadRequest());
        mvc.perform(post(LIST).contentType(MediaType.APPLICATION_JSON).content("{\"id\":\"1\",\"name\":\"重复\"}"))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.message").isNotEmpty());
        mvc.perform(put(LIST + "/1").contentType(MediaType.APPLICATION_JSON).content("{\"id\":\"other\",\"name\":\"改名\"}"))
                .andExpect(status().isBadRequest());
        mvc.perform(post(LIST).contentType(MediaType.APPLICATION_JSON).content("{}")).andExpect(status().isBadRequest());
        mvc.perform(post(LIST).contentType(MediaType.APPLICATION_JSON).content("{\"nested\":{}}"))
                .andExpect(status().isBadRequest());
        mvc.perform(delete(LIST + "/missing")).andExpect(status().isNotFound());
        mvc.perform(get("/api/stats")).andExpect(jsonPath("$.total").value(4)).andExpect(jsonPath("$.operations").value(0));
    }
}
