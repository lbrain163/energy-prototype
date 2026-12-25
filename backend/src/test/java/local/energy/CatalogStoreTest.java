package local.energy;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.SingleConnectionDataSource;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;

class CatalogStoreTest {
    private final ObjectMapper json = new ObjectMapper();
    private final SingleConnectionDataSource source = new SingleConnectionDataSource("jdbc:sqlite::memory:", true);
    private final JdbcTemplate db = new JdbcTemplate(source);

    @AfterEach
    void close() {
        source.destroy();
    }

    private void roundTrip(ObjectNode input) {
        db.execute("PRAGMA foreign_keys=ON");
        new CatalogStore(db, json).install(input);
        ObjectNode expected = input.deepCopy();
        expected.remove("records");
        ObjectNode actual = new CatalogStore(db, json).read();
        assertFalse(actual.has("records"));
        assertEquals(expected, actual);
        assertTrue(db.queryForList("PRAGMA foreign_key_check").isEmpty());
    }

    private ObjectNode fixture() throws IOException {
        return json.readValue(CatalogStoreTest.class.getResource("/sample.json"), ObjectNode.class);
    }

    @Test
    void smallCatalogPreservesMissingPropertiesAndEmptyCollections() throws IOException {
        ObjectNode small = fixture();
        small.withArray("pages").addObject().put("id", "untitled").putArray("tabs");
        ((ObjectNode) small.get("dicts")).putArray("empty");
        roundTrip(small);
        Map<String, Object> page = db.queryForMap("SELECT * FROM oss_pages WHERE page_id='untitled'");
        assertEquals("untitled", page.get("page_name"));
        assertEquals("untitled", page.get("menu_path"));
        assertEquals("#/untitled", page.get("route"));
        assertEquals("/html/#/untitled", page.get("html_url"));
        assertEquals("/vue/#/untitled", page.get("vue_url"));
    }

    @Test
    void sampleRowsPreserveMissingValuesNullsAndNativeTypes() throws IOException {
        ObjectNode small = fixture();
        ObjectNode page = small.putObject("samples").putObject("sample");
        page.putArray("fields").add("code").add("number").add("enabled").add("ratio").add("empty").add("missing");
        ArrayNode rows = page.putArray("rows");
        rows.addObject().put("code", "0301").put("number", 301).put("enabled", false).put("ratio", 0.25).putNull("empty");
        rows.addObject();
        roundTrip(small);
        assertEquals("text", db.queryForObject("SELECT typeof(value) FROM oss_sample_values WHERE field_name='code'", String.class));
        assertEquals("integer", db.queryForObject("SELECT typeof(value) FROM oss_sample_values WHERE field_name='number'", String.class));
        assertEquals(5, db.queryForObject("SELECT count(*) FROM oss_sample_values", Integer.class));
    }

    @Test
    void completeReferenceCatalogRoundTripsFromRelationalTables() throws IOException {
        Path root = Paths.get("").toAbsolutePath();
        while (root != null && !Files.isRegularFile(root.resolve("reference/catalog.json"))) root = root.getParent();
        assertNotNull(root, "缺少项目中的 reference/catalog.json");
        ObjectNode full = json.readValue(root.resolve("reference/catalog.json").toFile(), ObjectNode.class);
        roundTrip(full);
        Map<String, Object> page = db.queryForMap("SELECT * FROM oss_pages WHERE page_id='p20'");
        assertEquals("项目管理", page.get("page_name"));
        assertEquals("路灯管理 / 资源管理 / 项目管理", page.get("menu_path"));
        assertEquals("#/p20", page.get("route"));
        assertEquals("/html/#/p20", page.get("html_url"));
        assertEquals("/vue/#/p20", page.get("vue_url"));
        db.update("UPDATE oss_page_columns SET column_name=? WHERE page_id=? AND position=0", "列名修改测试", "p20");
        ObjectNode restored = new CatalogStore(db, json).read();
        assertTrue(restored.withArray("pages").findParents("id").stream()
                .anyMatch(p -> "p20".equals(p.path("id").asText()) && "列名修改测试".equals(p.at("/columns/0").asText())));
    }
}
