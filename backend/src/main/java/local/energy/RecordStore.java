package local.energy;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowCallbackHandler;
import org.springframework.web.server.ResponseStatusException;

import java.util.*;

/** All mutations run inside the transaction managed by DemoStore. */
final class RecordStore {
    private final JdbcTemplate db;
    private final ObjectMapper json;

    RecordStore(JdbcTemplate db, ObjectMapper json) {
        this.db = db;
        this.json = json;
    }

    private static final String HEADER = "(page_id,id,page_name,menu_path,route,html_url,vue_url,id_type)";
    private static final String COLUMNS = "page_id,?,page_name,menu_path,route,html_url,vue_url,?";
    private static final String CELLS = "(page_id,record_id,position,field_name,value,value_type,attachment_id) VALUES(?,?,?,?,?,?,?)";

    /** Snapshot arrays arrive newest first. Legacy live rows are read in ascending rowid order. */
    void importPage(String page, List<ObjectNode> rows, boolean snapshot) {
        List<Object[]> headers = new ArrayList<>(), fields = new ArrayList<>();
        String target = snapshot ? "oss_initial_snapshot" : "oss_records";
        for (ObjectNode row : rows) {
            String id = row.path("id").asText("");
            if (!DemoStore.validId(id)) throw new IllegalStateException("无效的行标识 " + page);
            headers.add(new Object[]{id, Scalar.of(row.get("id")).type, page});
            addCells(fields, page, row);
        }
        if (headers.isEmpty()) return;
        db.batchUpdate("INSERT INTO " + target + HEADER + " SELECT " + COLUMNS + " FROM oss_pages WHERE page_id=?", headers);
        if (!fields.isEmpty()) db.batchUpdate("INSERT INTO " + (snapshot ? "oss_snapshot_fields" : "oss_record_fields") + CELLS, fields);
    }

    private void addCells(List<Object[]> list, String page, ObjectNode row) {
        int index = 0;
        for (Iterator<Map.Entry<String, JsonNode>> it = row.fields(); it.hasNext();) {
            Map.Entry<String, JsonNode> cell = it.next();
            if (cell.getKey().equals("id")) continue;
            Scalar scalar = Scalar.of(cell.getValue());
            list.add(new Object[]{page, row.get("id").asText(), index++, cell.getKey(),
                    scalar.value, scalar.type, scalar.saveAttachment(db)});
        }
    }

    void restore() {
        db.update("DELETE FROM oss_records");
        db.update("INSERT INTO oss_records(seq,page_id,id,page_name,menu_path,route,html_url,vue_url,id_type) " +
                "SELECT seq,page_id,id,page_name,menu_path,route,html_url,vue_url,id_type FROM oss_initial_snapshot");
        db.update("INSERT INTO oss_record_fields(page_id,record_id,position,field_name,value,value_type,attachment_id) " +
                "SELECT page_id,record_id,position,field_name,value,value_type,attachment_id FROM oss_snapshot_fields");
        clearOrphanImages();
    }

    void clearOrphanImages() {
        db.update("DELETE FROM oss_attachments WHERE attachment_id NOT IN (" +
                "SELECT attachment_id FROM oss_record_fields WHERE attachment_id IS NOT NULL UNION " +
                "SELECT attachment_id FROM oss_snapshot_fields WHERE attachment_id IS NOT NULL)");
    }

    void insert(String page, ObjectNode row) {
        int n = db.update("INSERT INTO oss_records" + HEADER + " SELECT " + COLUMNS +
                        " FROM oss_pages WHERE page_id=? ON CONFLICT(page_id,id) DO NOTHING",
                row.get("id").asText(), Scalar.of(row.get("id")).type, page);
        if (n != 1) throw new ResponseStatusException(HttpStatus.CONFLICT,"记录 ID 已存在");
        writeFields(page, row);
    }

    void replace(String page, ObjectNode row) {
        db.update("DELETE FROM oss_record_fields WHERE page_id=? AND record_id=?", page, row.get("id").asText());
        writeFields(page, row);
    }

    private void writeFields(String page, ObjectNode row) {
        List<Object[]> fields = new ArrayList<>();
        addCells(fields, page, row);
        db.batchUpdate("INSERT INTO oss_record_fields" + CELLS, fields);
        ensureView(page, Collections.singletonList(row), false);
    }

    List<ObjectNode> rows(String page, String id) {
        String sql = "SELECT r.id,r.id_type,f.field_name,f.value_type,f.value,a.media_type,a.content " +
                "FROM oss_records r LEFT JOIN oss_record_fields f ON f.page_id=r.page_id AND f.record_id=r.id " +
                "LEFT JOIN oss_attachments a ON a.attachment_id=f.attachment_id WHERE r.page_id=? " +
                (id == null ? "" : "AND r.id=? ") + "ORDER BY r.seq DESC,f.position";
        Map<String,ObjectNode> result = new LinkedHashMap<>();
        db.query(sql, (RowCallbackHandler) rs -> {
            String key = rs.getString(1);
            ObjectNode row = result.get(key);
            if (row == null) {
                row = json.createObjectNode();
                row.set("id", Scalar.read(rs.getString(2), key));
                result.put(key, row);
            }
            String field = rs.getString(3);
            if (field == null) return;
            String type = rs.getString(4);
            if ("attachment".equals(type)) {
                row.put(field, "data:" + rs.getString(6) + ";base64," + Base64.getEncoder().encodeToString(rs.getBytes(7)));
            } else if ("decimal".equals(type)) {
                row.put(field, rs.getDouble(5));
            } else {
                row.set(field, Scalar.read(type, rs.getString(5)));
            }
        }, id == null ? new Object[]{page} : new Object[]{page,id});
        return new ArrayList<>(result.values());
    }

    static String quoted(String name) {
        return "\"" + name.replace("\"","\"\"") + "\"";
    }
    static String literal(String text) {
        return "'" + text.replace("'","''") + "'";
    }

    private Map<String,String> columns(String page) {
        Map<String,String> names = new LinkedHashMap<>();
        db.query("SELECT field_name,column_name FROM oss_record_columns WHERE page_id=? ORDER BY position",
                (RowCallbackHandler) rs -> names.put(rs.getString(1),rs.getString(2)),page);
        return names;
    }

    void recreateView(String page) {
        createView(page,columns(page),true);
    }

    /** One ordinary, read-only SQL projection per page. Remember aliases when new fields are introduced. */
    void ensureView(String page, List<ObjectNode> rows, boolean install) {
        Map<String,String> names = install ? new LinkedHashMap<>() : columns(page);
        int oldCount = names.size();
        Set<String> used = new TreeSet<>(String.CASE_INSENSITIVE_ORDER);
        used.addAll(Arrays.asList("page_id","id","page_name","menu_path","route","html_url","vue_url"));
        used.addAll(names.values());
        for (ObjectNode row : rows) {
            row.fieldNames().forEachRemaining(field -> {
                if (field.equals("id") || names.containsKey(field)) return;
                if (field.indexOf('\0') >= 0 || field.trim().isEmpty()) throw DemoStore.badRequest("无效的字段名");
                String alias = field;
                for (int n = 2; !used.add(alias); n++) alias = field + "_" + n;
                db.update("INSERT INTO oss_record_columns(page_id,field_name,column_name,position) VALUES(?,?,?,?)",
                        page,field,alias,names.size());
                names.put(field,alias);
            });
        }
        if (!install && names.size() == oldCount) return;
        createView(page,names,!install);
    }

    private void createView(String page, Map<String,String> names, boolean replace) {
        String view = quoted("v_" + page);
        StringBuilder sql = new StringBuilder("CREATE VIEW ").append(view).append(
                " AS SELECT r.page_id,r.id,r.page_name,r.menu_path,r.route,r.html_url,r.vue_url");
        names.forEach((field,alias) -> sql.append(",MAX(CASE WHEN f.field_name=").append(literal(field))
                .append(" THEN COALESCE(f.value, f.attachment_id) END) AS ").append(quoted(alias)));
        sql.append(" FROM oss_records r LEFT JOIN oss_record_fields f ON f.page_id=r.page_id AND f.record_id=r.id ")
                .append("WHERE r.page_id=").append(literal(page)).append(" GROUP BY r.seq");
        if (replace) db.execute("DROP VIEW IF EXISTS " + view);
        db.execute(sql.toString());
    }
}
