package local.energy;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;
import java.util.UUID;

@Service
public class DemoStore {
    private final JdbcTemplate db;
    private final ObjectMapper json;
    private final ObjectNode catalog;
    private final Set<String> pages = new LinkedHashSet<>();
    private final RecordStore records;
    private final AuditLog audit;

    public DemoStore(JdbcTemplate db, ObjectMapper json, PlatformTransactionManager tx,
                     @Value("${energy.catalog}") String file) {
        this.db = db;
        this.json = json;
        records = new RecordStore(db,json);
        audit = new AuditLog(db,json);
        catalog = new SchemaUpgrade(db,json,records,audit).open(tx,file);
        for (JsonNode page : catalog.path("pages")) pages.add(page.path("id").asText());
    }

    static boolean validId(String id) {
        return !id.trim().isEmpty() && id.length() <= 128 && !id.contains("/") && !id.contains("\\")
                && !id.equals(".") && !id.equals("..") && id.chars().noneMatch(Character::isISOControl);
    }

    private void checkPage(String page) {
        if (!pages.contains(page)) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "页面不存在");
    }

    private static void validate(ObjectNode row) {
        if (row.size() == 0 || (row.size() == 1 && row.has("id"))) throw badRequest("请填写记录内容");
        row.fields().forEachRemaining(field -> {
            if (field.getKey().trim().isEmpty() || field.getKey().indexOf('\0')>=0 || !field.getValue().isValueNode()) {
                throw badRequest("字段名不能为空，字段值只支持文本、数字、布尔值或空值");
            }
        });
        if (row.has("id") && !validId(row.path("id").asText(""))) throw badRequest("记录 ID 无效");
    }

    static ResponseStatusException badRequest(String reason) {
        return new ResponseStatusException(HttpStatus.BAD_REQUEST, reason);
    }

    public ObjectNode catalog() {
        return catalog;
    }

    @Transactional
    public ObjectNode list(String pageId, RecordQuery query, int page, int size, String sort, String order) {
        checkPage(pageId);
        ObjectNode result = query.apply(records.rows(pageId,null),page,size,sort,order);
        audit.read("query",pageId,null,"列表查询 · 第 " + page + " 页 · 每页 " + size + " 条",result.get("total").asInt());
        return result;
    }

    private ObjectNode find(String page, String id) {
        checkPage(page);
        List<ObjectNode> rows = records.rows(page,id);
        if (rows.isEmpty()) throw new ResponseStatusException(HttpStatus.NOT_FOUND,"记录不存在");
        return rows.get(0);
    }

    @Transactional
    public ObjectNode record(String page, String id) {
        ObjectNode row = find(page,id);
        audit.read("detail",page,id,"查看详情",1);
        return row;
    }

    @Transactional
    public ObjectNode create(String page, ObjectNode row) {
        checkPage(page);
        validate(row);
        if (!row.has("id")) row.put("id", UUID.randomUUID().toString());
        records.insert(page,row);
        audit.mutation(null,"create",page,row.get("id").asText(),null,row);
        return row;
    }

    @Transactional
    public ObjectNode update(String page, String id, ObjectNode patch) {
        ObjectNode before = find(page,id);
        validate(patch);
        if (patch.has("id") && !id.equals(patch.path("id").asText())) throw badRequest("不能更改记录 ID");
        ObjectNode row = before.deepCopy();
        row.setAll(patch);
        row.set("id",before.get("id"));
        records.replace(page,row);
        audit.mutation(null,"update",page,id,before,row);
        records.clearOrphanImages();
        return row;
    }

    @Transactional
    public void remove(String page, String id) {
        ObjectNode before = find(page,id);
        db.update("DELETE FROM oss_records WHERE page_id=? AND id=?",page,id);
        audit.mutation(null,"delete",page,id,before,null);
        records.clearOrphanImages();
    }

    @Transactional
    public void batch(String page, ObjectNode changes) {
        checkPage(page);
        changes.fields().forEachRemaining(entry -> {
            String key = entry.getKey();
            if (!"create".equals(key) && !"update".equals(key) && !"delete".equals(key)) {
                throw badRequest("仅支持 create、update 和 delete 操作");
            }
            if (!entry.getValue().isArray()) throw badRequest(key + " 必须是数组");
        });
        JsonNode creates = changes.path("create");
        JsonNode updates = changes.path("update");
        JsonNode deletes = changes.path("delete");
        int count = creates.size() + updates.size() + deletes.size();
        if (count < 1 || count > 500) throw badRequest("每批应包含 1 至 500 条操作");

        // Lists use descending sequence, so insert in reverse to preserve the submitted order.
        for (int i = creates.size() - 1; i >= 0; i--) {
            JsonNode row = creates.get(i);
            if (!row.isObject()) throw badRequest("新增记录必须是对象");
            create(page, (ObjectNode) row);
        }
        for (JsonNode patch : updates) {
            String id = patch.path("id").asText("");
            if (!patch.isObject() || !validId(id)) throw badRequest("修改记录必须包含有效 ID");
            update(page, id, (ObjectNode) patch);
        }
        for (JsonNode id : deletes) {
            if (!id.isTextual() || !validId(id.textValue())) throw badRequest("删除记录必须提供字符串 ID");
            remove(page, id.textValue());
        }
    }

    @Transactional
    public void reset() {
        records.restore();
        audit.read("reset",null,null,"恢复初始样本",db.queryForObject("SELECT count(*) FROM oss_records",Integer.class));
    }

    @Transactional
    public void event(ObjectNode event) {
        audit.uiEvent(event);
    }

    @Transactional
    public ObjectNode logs(String pageId, String action, String client, int page, int size) {
        return audit.list(pageId,action,client,page,size);
    }

    @Transactional
    public ObjectNode stats() {
        ObjectNode stats = json.createObjectNode();
        ObjectNode counts = stats.putObject("counts");
        for (String page : pages) counts.put(page, 0);
        db.query("SELECT page_id,count(*) FROM oss_records GROUP BY page_id", rs -> {
            counts.put(rs.getString(1), rs.getLong(2));
        });
        stats.put("total", db.queryForObject("SELECT count(*) FROM oss_records", Long.class));
        audit.counts(stats);
        return stats;
    }
}
