package local.energy;

import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.util.StreamUtils;

import java.io.IOException;
import java.io.InputStream;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.StringJoiner;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import static local.energy.RecordStore.literal;

/** The schema files are the single source of table and column descriptions. */
final class SqliteSchema {
    private static final Pattern TABLE = Pattern.compile("(?m)^CREATE TABLE (oss_[a-z0-9_]+) \\(");
    private static final Pattern NOTE = Pattern.compile("/\\*\\s*(.*?)\\s*\\*/");

    private SqliteSchema() {}

    static List<String> createTables(JdbcTemplate db, String resource) {
        List<String> created = new ArrayList<>();
        // Only bundled DDL is accepted here. Each statement ends with a line-final semicolon.
        // Spring's default script runner would strip the comments before SQLite stores the DDL.
        try (InputStream in = new ClassPathResource(resource).getInputStream()) {
            String ddl = StreamUtils.copyToString(in, StandardCharsets.UTF_8);
            for (String part : ddl.split("(?m);[ \\t]*\\r?$")) {
                String sql = part.trim();
                if (sql.isEmpty()) continue;
                Matcher m = TABLE.matcher(sql);
                if (m.find()) created.add(m.group(1));
                db.execute(sql);
            }
            return created;
        } catch (IOException error) {
            throw new UncheckedIOException("无法读取建表文件 " + resource, error);
        }
    }

    static void installComments(JdbcTemplate db) {
        StringJoiner tables = new StringJoiner(",\n");
        StringJoiner columns = new StringJoiner(",\n");
        for (Map<String,Object> row : db.queryForList(
                "SELECT name,sql FROM sqlite_master WHERE type='table' AND name GLOB 'oss_*' ORDER BY name")) {
            String name = (String) row.get("name");
            String ddl = (String) row.get("sql");
            Matcher notes = NOTE.matcher(ddl);
            String description = nextComment(notes,name);
            List<Map<String,Object>> fields = db.queryForList(
                    "SELECT cid+1 AS pos,name,type FROM pragma_table_info(?) ORDER BY cid",name);
            tables.add("(" + literal(name) + "," + literal(description) + "," + fields.size() + ")");
            for (Map<String,Object> field : fields) {
                String key = (String) field.get("name");
                String type = (String) field.get("type");
                String comment = nextComment(notes,name+"."+key);
                columns.add("(" + literal(name) + "," + field.get("pos") + "," + literal(key) + "," +
                        literal(type.isEmpty() ? "动态" : type) + "," + literal(comment) + ")");
            }
            if (notes.find()) throw new IllegalStateException("注释数量与字段不一致 " + name);
        }
        db.execute("CREATE VIEW v_table_comments(table_name,table_comment,column_count) AS VALUES\n" + tables);
        db.execute("CREATE VIEW v_column_comments AS WITH c(table_name,position,column_name,column_type,column_comment) AS (VALUES\n" +
                columns + ")\nSELECT c.table_name,t.table_comment,c.position,c.column_name,c.column_type,c.column_comment " +
                "FROM c JOIN v_table_comments t ON t.table_name=c.table_name ORDER BY c.table_name,c.position");
    }

    private static String nextComment(Matcher notes, String field) {
        if (!notes.find() || notes.group(1).trim().isEmpty()) throw new IllegalStateException("缺少注释 " + field);
        return notes.group(1);
    }
}
