package local.energy;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowCallbackHandler;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.Iterator;
import java.util.List;
import java.util.Map;
import java.util.StringJoiner;

/** Ordered catalog metadata. The caller owns installation and migration transactions. */
final class CatalogStore {
    // Only these fixed table names are used to build SQL. The values are always bound.
    private enum Section {
        PATH("path", "oss_page_path_segments", "menu_name"),
        ACTIONS("actions", "oss_page_actions", "action_name"),
        ROW_ACTIONS("rowActions", "oss_page_row_actions", "action_name"),
        FORM("form", "oss_page_form_fields", "field_name"),
        TABS("tabs", "oss_page_tabs", "tab_name"),
        HEADINGS("headings", "oss_page_headings", "heading");

        final String field, table, column;

        Section(String field, String table, String column) {
            this.field = field;
            this.table = table;
            this.column = column;
        }
    }

    private final JdbcTemplate db;
    private final ObjectMapper json;

    CatalogStore(JdbcTemplate db, ObjectMapper json) {
        this.db = db;
        this.json = json;
    }

    void install(ObjectNode source) {
        SqliteSchema.createTables(db, "catalog-schema.sql");
        db.update("INSERT INTO oss_catalog_info(id,has_samples) VALUES(1,?)", source.has("samples") ? 1 : 0);
        List<Object[]> menus = new ArrayList<>();
        collectMenus(source.path("menus"), null, menus);
        insert("INSERT INTO oss_menus(node_no,parent_no,menu_id,title,name,icon,has_children_list) VALUES(?,?,?,?,?,?,?)", menus);
        installPages(source.path("pages"));
        installDictionaries(source.path("dicts"));
        installSamples(source.path("samples"));
    }

    private void insert(String sql, List<Object[]> rows) {
        if (!rows.isEmpty()) db.batchUpdate(sql, rows);
    }

    private static String text(JsonNode item, String field) {
        return item.path(field).asText(null);
    }

    private static Integer integer(JsonNode node) {
        return node.isMissingNode() || node.isNull() ? null : node.intValue();
    }

    private static void collectMenus(JsonNode menus, Integer parent, List<Object[]> rows) {
        // Preorder makes both the parent and the original sibling ordering recoverable.
        for (JsonNode menu : menus) {
            int node = rows.size() + 1;
            rows.add(new Object[]{node, parent, text(menu, "id"), text(menu, "title"), text(menu, "name"),
                    text(menu, "icon"), menu.has("children") ? 1 : 0});
            collectMenus(menu.path("children"), node, rows);
        }
    }

    private void installPages(JsonNode pages) {
        List<Object[]> headers = new ArrayList<>(), sections = new ArrayList<>();
        List<Object[]> columns = new ArrayList<>(), filters = new ArrayList<>();
        for (JsonNode page : pages) {
            String id = page.path("id").asText("");
            if (id.trim().isEmpty()) throw new IllegalStateException("页面缺少 ID");
            String name = page.path("title").asText(id);
            StringJoiner path = new StringJoiner(" / ");
            page.path("path").forEach(entry -> path.add(entry.asText()));
            String route = "#/" + id;
            headers.add(new Object[]{id, name, path.add(name).toString(), route, "/html/" + route,
                    "/vue/" + route, headers.size(), page.has("title") ? 1 : 0, text(page, "kind"),
                    text(page, "source"), integer(page.path("collapsed")), integer(page.path("sampleCount")),
                    integer(page.path("responseCount"))});

            page.fields().forEachRemaining(entry -> {
                if (entry.getValue().isArray()) sections.add(new Object[]{id, entry.getKey()});
            });
            JsonNode names = page.path("columns"), widths = page.path("widths");
            for (int i = 0; i < Math.max(names.size(), widths.size()); i++) {
                columns.add(new Object[]{id, i, names.path(i).asText(null), integer(widths.path(i))});
            }
            int pos = 0;
            for (JsonNode filter : page.path("filters")) {
                filters.add(new Object[]{id, pos++, text(filter, "key"), text(filter, "label"),
                        text(filter, "type"), text(filter, "placeholder")});
            }
        }
        insert("INSERT INTO oss_pages(page_id,page_name,menu_path,route,html_url,vue_url,position,has_title," +
                "kind,source,collapsed,sample_count,response_count) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)", headers);
        insert("INSERT INTO oss_page_sections(page_id,section_name) VALUES(?,?)", sections);
        insert("INSERT INTO oss_page_columns(page_id,position,column_name,width) VALUES(?,?,?,?)", columns);
        insert("INSERT INTO oss_page_filters(page_id,position,field_key,label,control_type,placeholder) VALUES(?,?,?,?,?,?)", filters);
        for (Section section : Section.values()) {
            List<Object[]> values = new ArrayList<>();
            for (JsonNode page : pages) {
                int pos = 0;
                for (JsonNode item : page.path(section.field)) {
                    values.add(new Object[]{text(page, "id"), pos++, item.asText()});
                }
            }
            insert("INSERT INTO " + section.table + "(page_id,position," + section.column + ") VALUES(?,?,?)", values);
        }
    }

    private void installDictionaries(JsonNode dicts) {
        List<Object[]> headers = new ArrayList<>(), labels = new ArrayList<>();
        dicts.fields().forEachRemaining(entry -> {
            String key = entry.getKey();
            headers.add(new Object[]{key, headers.size()});
            int pos = 0;
            for (JsonNode value : entry.getValue()) labels.add(new Object[]{key, pos++, value.asText()});
        });
        insert("INSERT INTO oss_dictionaries(dict_name,position) VALUES(?,?)", headers);
        insert("INSERT INTO oss_dictionary_items(dict_name,position,label) VALUES(?,?,?)", labels);
    }

    private void installSamples(JsonNode samples) {
        List<Object[]> pages = new ArrayList<>(), fields = new ArrayList<>();
        List<Object[]> rows = new ArrayList<>(), values = new ArrayList<>();
        samples.fields().forEachRemaining(entry -> {
            String id = entry.getKey();
            pages.add(new Object[]{id, pages.size()});
            int pos = 0;
            for (JsonNode field : entry.getValue().path("fields")) fields.add(new Object[]{id, pos++, field.asText()});
            int rowNo = 0;
            for (JsonNode row : entry.getValue().path("rows")) {
                rows.add(new Object[]{id, rowNo});
                int column = 0;
                for (Iterator<Map.Entry<String, JsonNode>> it = row.fields(); it.hasNext();) {
                    Map.Entry<String, JsonNode> field = it.next();
                    Scalar scalar = Scalar.of(field.getValue());
                    if ("attachment".equals(scalar.type)) throw new IllegalArgumentException("目录样本不能包含图片附件");
                    values.add(new Object[]{id, rowNo, column++, field.getKey(), scalar.value, scalar.type});
                }
                rowNo++;
            }
        });
        insert("INSERT INTO oss_sample_pages(page_id,position) VALUES(?,?)", pages);
        insert("INSERT INTO oss_sample_fields(page_id,position,field_name) VALUES(?,?,?)", fields);
        insert("INSERT INTO oss_sample_rows(page_id,row_no) VALUES(?,?)", rows);
        insert("INSERT INTO oss_sample_values(page_id,row_no,position,field_name,value,value_type) VALUES(?,?,?,?,?,?)", values);
    }

    ObjectNode read() {
        ObjectNode catalog = json.createObjectNode();
        readMenus(catalog.putArray("menus"));
        readPages(catalog.putArray("pages"));
        readDictionaries(catalog.putObject("dicts"));
        if (db.queryForObject("SELECT has_samples FROM oss_catalog_info WHERE id=1", Boolean.class)) {
            readSamples(catalog.putObject("samples"));
        }
        return catalog;
    }

    private static void put(ObjectNode node, String field, String value) {
        if (value != null) node.put(field, value);
    }

    private void readMenus(ArrayNode roots) {
        Map<Integer, ArrayNode> children = new HashMap<>();
        children.put(0, roots);
        db.query("SELECT * FROM oss_menus ORDER BY node_no", (RowCallbackHandler) rs -> {
            ObjectNode item = children.get(rs.getInt("parent_no")).addObject();
            put(item, "id", rs.getString("menu_id"));
            put(item, "title", rs.getString("title"));
            put(item, "name", rs.getString("name"));
            put(item, "icon", rs.getString("icon"));
            if (rs.getBoolean("has_children_list")) children.put(rs.getInt("node_no"), item.putArray("children"));
        });
    }

    private void readPages(ArrayNode pages) {
        Map<String, ObjectNode> byId = new HashMap<>();
        db.query("SELECT * FROM oss_pages ORDER BY position", (RowCallbackHandler) rs -> {
            String id = rs.getString("page_id");
            ObjectNode page = pages.addObject().put("id", id);
            byId.put(id, page);
            if (rs.getBoolean("has_title")) page.put("title", rs.getString("page_name"));
            put(page, "kind", rs.getString("kind"));
            put(page, "source", rs.getString("source"));
            if (rs.getObject("collapsed") != null) page.put("collapsed", rs.getInt("collapsed"));
            if (rs.getObject("sample_count") != null) page.put("sampleCount", rs.getInt("sample_count"));
            if (rs.getObject("response_count") != null) page.put("responseCount", rs.getInt("response_count"));
        });
        db.query("SELECT page_id,section_name FROM oss_page_sections", (RowCallbackHandler) rs ->
                byId.get(rs.getString(1)).putArray(rs.getString(2)));
        db.query("SELECT * FROM oss_page_columns ORDER BY page_id,position", (RowCallbackHandler) rs -> {
            ObjectNode page = byId.get(rs.getString("page_id"));
            if (rs.getString("column_name") != null) page.withArray("columns").add(rs.getString("column_name"));
            if (rs.getObject("width") != null) page.withArray("widths").add(rs.getInt("width"));
        });
        db.query("SELECT * FROM oss_page_filters ORDER BY page_id,position", (RowCallbackHandler) rs -> {
            ObjectNode field = byId.get(rs.getString("page_id")).withArray("filters").addObject();
            put(field, "key", rs.getString("field_key"));
            put(field, "label", rs.getString("label"));
            put(field, "type", rs.getString("control_type"));
            put(field, "placeholder", rs.getString("placeholder"));
        });
        for (Section section : Section.values()) {
            db.query("SELECT page_id," + section.column + " FROM " + section.table + " ORDER BY page_id,position",
                    (RowCallbackHandler) rs -> byId.get(rs.getString(1)).withArray(section.field).add(rs.getString(2)));
        }
    }

    private void readDictionaries(ObjectNode dicts) {
        db.query("SELECT d.dict_name,i.label FROM oss_dictionaries d LEFT JOIN oss_dictionary_items i ON d.dict_name=i.dict_name " +
                "ORDER BY d.position,i.position", (RowCallbackHandler) rs -> {
            ArrayNode labels = dicts.withArray(rs.getString(1));
            if (rs.getString(2) != null) labels.add(rs.getString(2));
        });
    }

    private void readSamples(ObjectNode samples) {
        db.query("SELECT page_id FROM oss_sample_pages ORDER BY position", (RowCallbackHandler) rs -> {
            ObjectNode page = samples.putObject(rs.getString(1));
            page.putArray("fields");
            page.putArray("rows");
        });
        db.query("SELECT page_id,field_name FROM oss_sample_fields ORDER BY page_id,position", (RowCallbackHandler) rs ->
                ((ObjectNode)samples.get(rs.getString(1))).withArray("fields").add(rs.getString(2)));
        db.query("SELECT page_id FROM oss_sample_rows ORDER BY page_id,row_no", (RowCallbackHandler) rs ->
                ((ObjectNode)samples.get(rs.getString(1))).withArray("rows").addObject());
        db.query("SELECT * FROM oss_sample_values ORDER BY page_id,row_no,position", (RowCallbackHandler) rs -> {
            ObjectNode row = (ObjectNode) samples.get(rs.getString("page_id")).get("rows").get(rs.getInt("row_no"));
            row.set(rs.getString("field_name"), Scalar.read(rs.getString("value_type"), rs.getString("value")));
        });
    }
}
