package local.energy;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.jdbc.datasource.SingleConnectionDataSource;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.stream.Stream;

import static org.junit.jupiter.api.Assertions.*;

class SchemaUpgradeTest {
    @Test
    void inconsistentV1RollsBackIncludingTableRenamesAndHasRecoveryCopy(@TempDir Path dir) throws Exception {
        ObjectMapper json = new ObjectMapper();
        String snapshot = json.readTree(getClass().getResource("/sample.json")).toString();
        SingleConnectionDataSource source = new SingleConnectionDataSource(
                "jdbc:sqlite:"+dir.resolve("broken.sqlite"),true);
        try {
            JdbcTemplate db = new JdbcTemplate(source);
            db.execute("PRAGMA foreign_keys=ON");
            db.execute("CREATE TABLE initial_snapshot (id INTEGER PRIMARY KEY,payload TEXT)");
            db.execute("CREATE TABLE records (page_id TEXT,id TEXT,payload TEXT)");
            db.execute("CREATE TABLE operation_log (created_at TEXT,action TEXT,page_id TEXT,record_id TEXT,before_json TEXT,after_json TEXT)");
            db.update("INSERT INTO initial_snapshot VALUES(1,?)",snapshot);
            db.update("INSERT INTO records VALUES('sample','99',?)","{\"id\":\"1\",\"name\":\"test\"}");
            SchemaUpgrade upgrade = new SchemaUpgrade(db,json,new RecordStore(db,json),new AuditLog(db,json));
            IllegalStateException error = assertThrows(IllegalStateException.class,()->
                    upgrade.open(new DataSourceTransactionManager(source),"unused.json"));
            assertTrue(error.getMessage().contains("不匹配"));
            assertEquals(0,db.queryForObject("PRAGMA user_version",Integer.class));
            assertEquals(snapshot,db.queryForObject("SELECT payload FROM initial_snapshot",String.class));
            assertEquals("99",db.queryForObject("SELECT id FROM records",String.class));
            assertEquals(3,db.queryForObject("SELECT count(*) FROM sqlite_master WHERE type='table'",Integer.class));
            try(Stream<Path> backups=Files.list(dir.resolve("backups"))) {
                Path file=backups.findFirst().orElseThrow(AssertionError::new);
                SingleConnectionDataSource copy=new SingleConnectionDataSource("jdbc:sqlite:"+file,true);
                try {
                    assertEquals(snapshot,new JdbcTemplate(copy).queryForObject("SELECT payload FROM initial_snapshot",String.class));
                } finally {copy.destroy();}
            }
        } finally {source.destroy();}
    }
}
