package local.energy;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowCallbackHandler;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.time.LocalDateTime;
import java.time.format.DateTimeFormatter;
import java.util.*;

final class SchemaUpgrade {
    private final JdbcTemplate db;
    private final ObjectMapper json;
    private final CatalogStore catalog;
    private final RecordStore records;
    private final AuditLog audit;

    SchemaUpgrade(JdbcTemplate db, ObjectMapper json, RecordStore records, AuditLog audit) {
        this.db = db;
        this.json = json;
        this.catalog = new CatalogStore(db,json);
        this.records = records;
        this.audit = audit;
    }

    ObjectNode open(PlatformTransactionManager tx, String seed) {
        int version = db.queryForObject("PRAGMA user_version",Integer.class);
        if (version == 3) return catalog.read();
        if (version < 0 || version > 2) throw new IllegalStateException("未知的数据库版本 " + version);
        int tables = db.queryForObject("SELECT count(*) FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'",Integer.class);
        boolean legacy = tables > 0;
        if (version == 2) {
            if (!hasColumn("records","page_name") || !hasColumn("record_fields","value_type")) {
                throw new IllegalStateException("无法识别 v2 数据库，已停止升级");
            }
            backup(2);
        } else if (legacy) {
            if (!hasColumn("initial_snapshot","payload") || !hasColumn("records","payload")
                    || !hasColumn("operation_log","before_json") || !hasColumn("operation_log","after_json")) {
                throw new IllegalStateException("无法识别原型库结构，已停止升级");
            }
            backup(1);
        }
        // Every DDL statement, the full copy, verification and version marker share a transaction.
        return new TransactionTemplate(tx).execute(status -> {
            ObjectNode result = version == 2 ? prefixTables() : install(seed,legacy);
            SqliteSchema.installComments(db);
            if (legacy) audit.migrated(version == 2 ? 2 : 1,
                    db.queryForObject("SELECT count(*) FROM oss_records",Integer.class));
            if (!db.queryForList("PRAGMA foreign_key_check").isEmpty()) throw new IllegalStateException("外键校验失败");
            db.execute("PRAGMA user_version=3");
            return result;
        });
    }

    /** Rebuild instead of just renaming so upgraded databases have the same annotated DDL as fresh ones. */
    private ObjectNode prefixTables() {
        db.execute("DROP VIEW IF EXISTS v_record_changes");
        db.execute("DROP VIEW IF EXISTS v_operation_log");
        db.execute("DROP VIEW IF EXISTS v_pages");
        List<String> created = SqliteSchema.createTables(db,"catalog-schema.sql");
        created.addAll(SqliteSchema.createTables(db,"business-schema.sql"));
        // These identifiers come only from the packaged schema, in parent-first order.
        for (String target : created) {
            String old = target.substring("oss_".length());
            String fields = "SELECT name FROM pragma_table_info(?) ORDER BY cid";
            if (!db.queryForList(fields,String.class,old).equals(db.queryForList(fields,String.class,target))) {
                throw new IllegalStateException("旧表结构与升级脚本不匹配 " + old);
            }
            db.update("INSERT INTO " + target + " SELECT * FROM " + old);
            if (!db.queryForObject("SELECT (SELECT count(*) FROM " + old + ")=(SELECT count(*) FROM " +
                    target + ")",Boolean.class)) throw new IllegalStateException("迁移前后记录数不一致 " + old);
        }
        for (String page : db.queryForList("SELECT page_id FROM oss_pages ORDER BY position",String.class)) {
            records.recreateView(page);
        }
        Collections.reverse(created);
        for (String target : created) db.execute("DROP TABLE " + target.substring("oss_".length()));
        return catalog.read();
    }

    private boolean hasColumn(String table, String name) {
        return db.queryForObject("SELECT count(*) FROM pragma_table_info(?) WHERE name=?",Integer.class,table,name)>0;
    }

    private void backup(int version) {
        String file = db.queryForObject("SELECT file FROM pragma_database_list WHERE name='main'",String.class);
        if (file == null || file.isEmpty()) return;
        Path path = Paths.get(file);
        Path copies = path.getParent().resolve("backups");
        String time = LocalDateTime.now().format(DateTimeFormatter.ofPattern("yyyyMMdd-HHmmss-SSS"));
        Path target = copies.resolve(path.getFileName()+".v"+version+"-"+time+".sqlite");
        try {
            Files.createDirectories(copies);
        } catch (IOException ex) {
            throw new IllegalStateException("无法创建备份目录，停止升级",ex);
        }
        db.update("VACUUM INTO ?",target.toString());
        System.out.println("已备份迁移前的 SQLite 数据库 " + target);
    }

    private ObjectNode decode(String text) {
        if (text==null) return null;
        try {
            return json.readValue(text,ObjectNode.class);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("旧库存在无法解析的数据，迁移已中止",e);
        }
    }

    private ObjectNode install(String seed, boolean legacy) {
        ObjectNode source;
        if (legacy) {
            db.execute("ALTER TABLE initial_snapshot RENAME TO v1_snapshot");
            db.execute("ALTER TABLE records RENAME TO v1_records");
            db.execute("ALTER TABLE operation_log RENAME TO v1_log");
            source = decode(db.queryForObject("SELECT payload FROM v1_snapshot WHERE id=1",String.class));
        } else {
            try {
                source = json.readValue(Paths.get(seed).toFile(),ObjectNode.class);
            } catch (IOException ex) {
                throw new IllegalStateException("无法读取初始样本，请检查 CATALOG_FILE",ex);
            }
        }
        if (source == null || !source.path("menus").isArray() || !source.path("pages").isArray()
                || !source.path("dicts").isObject() || !source.path("records").isObject()) {
            throw new IllegalStateException("初始数据需包含 menus、pages、dicts 和 records");
        }
        Set<String> pages = new LinkedHashSet<>();
        for (JsonNode page : source.path("pages")) {
            String id = page.path("id").asText("");
            if (!DemoStore.validId(id) || !pages.add(id)) throw new IllegalStateException("页面 ID 错误或重复 " + id);
        }
        catalog.install(source);
        SqliteSchema.createTables(db,"business-schema.sql");
        Map<String,List<ObjectNode>> initial = new LinkedHashMap<>();
        source.get("records").fields().forEachRemaining(entry -> {
            String page = entry.getKey();
            if (!pages.contains(page) || !entry.getValue().isArray()) throw new IllegalStateException("页面不匹配 " + page);
            List<ObjectNode> rows = new ArrayList<>();
            for (JsonNode node : entry.getValue()) rows.add((ObjectNode) node);
            Collections.reverse(rows);
            initial.put(page,rows);
            records.importPage(page,rows,true);
        });
        Map<String,List<ObjectNode>> live = new LinkedHashMap<>();
        if (legacy) {
            db.query("SELECT page_id,id,payload FROM v1_records ORDER BY rowid", (RowCallbackHandler) rs -> {
                String page = rs.getString(1);
                ObjectNode row = decode(rs.getString(3));
                if (!pages.contains(page) || !rs.getString(2).equals(row.path("id").asText())) {
                    throw new IllegalStateException("旧库记录与页面或行标识不匹配 " + page);
                }
                live.computeIfAbsent(page, k->new ArrayList<>()).add(row);
            });
            live.forEach((page,rows) -> records.importPage(page,rows,false));
            db.query("SELECT created_at,action,page_id,record_id,before_json,after_json FROM v1_log ORDER BY rowid",
                    (RowCallbackHandler) rs -> audit.mutation(rs.getString(1),rs.getString(2),rs.getString(3),rs.getString(4),
                            decode(rs.getString(5)),decode(rs.getString(6))));
        } else {
            records.restore();
        }
        for (String page : pages) {
            List<ObjectNode> rows = new ArrayList<>(initial.getOrDefault(page,Collections.emptyList()));
            Collections.reverse(rows);
            if (legacy) {
                List<ObjectNode> current = new ArrayList<>(live.getOrDefault(page, Collections.emptyList()));
                Collections.reverse(current);
                if (!records.rows(page,null).equals(current)) throw new IllegalStateException("迁移后记录校验失败 " + page);
                rows.addAll(current);
            }
            records.ensureView(page,rows,true);
        }
        ObjectNode result = catalog.read();
        source.remove("records");
        if (!result.equals(source)) throw new IllegalStateException("页面、字典或样本结构不一致，已取消迁移");
        if (legacy) {
            if (!db.queryForObject("SELECT (SELECT count(*) FROM oss_operation_log)=(SELECT count(*) FROM v1_log)",Boolean.class))
                throw new IllegalStateException("迁移前后操作日志数不一致");
            db.execute("DROP TABLE v1_log");
            db.execute("DROP TABLE v1_records");
            db.execute("DROP TABLE v1_snapshot");
        }
        return result;
    }
}
