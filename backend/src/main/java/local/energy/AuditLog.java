package local.energy;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;

import java.util.*;

final class AuditLog {
    private static final Set<String> EVENTS = new HashSet<>(Arrays.asList("visit","detail","export","simulate","favorite"));
    private static final Set<String> SCREENS = new HashSet<>(Arrays.asList("全景展示","全景大屏","监测告警","油机发电",
            "光伏发电","备电管理","汽车充电","低速充电","照明节能","路灯节能","能耗管理","能耗计量",
            "综合用电","供暖节能","换电管理","视频监控"));
    private final JdbcTemplate db;
    private final ObjectMapper json;

    AuditLog(JdbcTemplate db, ObjectMapper json) {
        this.db = db;
        this.json = json;
    }

    private static String client(String fallback) {
        String value = null;
        if (RequestContextHolder.getRequestAttributes() instanceof ServletRequestAttributes) {
            ServletRequestAttributes attrs = (ServletRequestAttributes) RequestContextHolder.getRequestAttributes();
            value = attrs.getRequest().getHeader("X-Demo-Client");
            if (value == null) {
                String ref = attrs.getRequest().getHeader("Referer");
                if (ref != null && ref.contains("/html/")) value = "html";
                if (ref != null && ref.contains("/vue/")) value = "vue";
            }
        }
        if (value == null) value = fallback;
        return "html".equals(value) || "vue".equals(value) || "hub".equals(value) ? value : "api";
    }

    private long append(String time, String client, String action, String page, String id, String label, Integer count) {
        String name = null, path = null, route = null;
        if (page != null) {
            List<Map<String,Object>> found = db.queryForList(
                    "SELECT page_name,menu_path,route FROM oss_pages WHERE page_id=?",page);
            if (!found.isEmpty()) {
                Map<String,Object> location = found.get(0);
                name = (String) location.get("page_name");
                path = (String) location.get("menu_path");
                route = (String) location.get("route");
            } else {
                switch (page) {
                    case "login": name = "登录页"; break;
                    case "panorama": name = "全景展示"; break;
                    case "nav": name = "平台导航"; break;
                    case "workbench": name = "工作台"; break;
                    default:
                        if (!SCREENS.contains(page) && !"legacy".equals(client)) throw DemoStore.badRequest("未知页面");
                        name = page;
                }
                path = SCREENS.contains(page) ? "大屏展示 / " + name : name;
                route = "#/" + page;
            }
        }
        db.update("INSERT INTO oss_operation_log(created_at,client,action,page_id,page_name,menu_path,route,record_id,label,result_count) " +
                "VALUES(COALESCE(?,strftime('%Y-%m-%d %H:%M:%f','now')),?,?,?,?,?,?,?,?,?)",
                time,client,action,page,name,path,route,id,label,count);
        return db.queryForObject("SELECT last_insert_rowid()",Long.class);
    }

    void uiEvent(ObjectNode event) {
        String action = event.path("action").asText("");
        String page = event.path("pageId").asText("");
        String label = event.path("label").asText("");
        String id = event.path("recordId").asText(null);
        if (!EVENTS.contains(action) || !DemoStore.validId(page) || label.length()>120 ||
                (id != null && !DemoStore.validId(id))) throw DemoStore.badRequest("无效的操作日志事件");
        append(null,client(event.path("client").asText()),action,page,id,label,null);
    }

    void read(String action, String page, String id, String label, Integer count) {
        append(null,client(null),action,page,id,label,count);
    }

    void migrated(int version, int count) {
        append(null,"system","migrate",null,null,"SQLite v" + version + " 升级到 v3",count);
    }

    void mutation(String time, String action, String page, String id, JsonNode before, JsonNode after) {
        String label = "create".equals(action) ? "新增" : "update".equals(action) ? "修改" : "删除";
        long log = append(time,time==null?client(null):"legacy",action,page,id,label,1);
        Set<String> names = new LinkedHashSet<>();
        if (before != null) before.fieldNames().forEachRemaining(names::add);
        if (after != null) after.fieldNames().forEachRemaining(names::add);
        List<Object[]> changes = new ArrayList<>();
        for (String field : names) {
            if ("id".equals(field)) continue;
            JsonNode prior = before==null ? null : before.get(field);
            JsonNode next = after==null ? null : after.get(field);
            if (Objects.equals(prior,next)) continue;
            Scalar a = Scalar.of(prior), b = Scalar.of(next);
            changes.add(new Object[]{log,field,a.auditValue(),b.auditValue(),a.type,b.type});
        }
        if (!changes.isEmpty()) db.batchUpdate(
                "INSERT INTO oss_operation_changes(log_id,field_name,old_value,new_value,old_type,new_type) VALUES(?,?,?,?,?,?)",
                changes);
    }

    void counts(ObjectNode stats) {
        stats.put("operations",db.queryForObject("SELECT count(*) FROM oss_operation_log WHERE action IN ('create','update','delete') " +
                "AND id>COALESCE((SELECT max(id) FROM oss_operation_log WHERE action='reset'),0)",Long.class));
        stats.put("logCount",db.queryForObject("SELECT count(*) FROM oss_operation_log",Long.class));
        stats.put("visits",db.queryForObject("SELECT count(*) FROM oss_operation_log WHERE action='visit'",Long.class));
        stats.put("queries",db.queryForObject("SELECT count(*) FROM oss_operation_log WHERE action='query'",Long.class));
    }

    ObjectNode list(String pageId, String action, String client, int page, int size) {
        if (page<1 || size<1 || size>200) throw DemoStore.badRequest("日志页码最小为 1，每页 1 至 200 条");
        StringBuilder where = new StringBuilder(" FROM oss_operation_log WHERE 1=1");
        List<Object> values = new ArrayList<>();
        if (!pageId.isEmpty()) { where.append(" AND page_id=?"); values.add(pageId); }
        if (!action.isEmpty()) { where.append(" AND action=?"); values.add(action); }
        if (!client.isEmpty()) { where.append(" AND client=?"); values.add(client); }
        ObjectNode result = json.createObjectNode();
        result.put("total",db.queryForObject("SELECT count(*)"+where,Long.class,values.toArray()));
        values.add(size);
        values.add((long)(page-1)*size);
        result.set("items",json.valueToTree(db.queryForList(
                "SELECT *"+where+" ORDER BY id DESC LIMIT ? OFFSET ?",values.toArray())));
        return result;
    }
}
