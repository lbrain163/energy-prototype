package local.energy;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.springframework.dao.DataAccessException;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import org.springframework.web.server.ResponseStatusException;

import java.util.Collections;
import java.util.Map;

@RestController
@RequestMapping("/api")
public class ApiController {
    private final DemoStore store;
    private final ObjectMapper json;
    private static final Map<String, Boolean> OK = Collections.singletonMap("ok", true);

    public ApiController(DemoStore store, ObjectMapper json) {
        this.store = store;
        this.json = json;
    }

    @GetMapping("/health")
    public Map<String, Boolean> health() {
        return OK;
    }

    @GetMapping("/catalog")
    public ObjectNode catalog() {
        return store.catalog();
    }

    @GetMapping("/stats")
    public ObjectNode stats() {
        return store.stats();
    }

    @GetMapping("/records/{pageId}")
    public ObjectNode list(@PathVariable String pageId,
                           @RequestParam(defaultValue = "") String q,
                           @RequestParam(defaultValue = "1") int page,
                           @RequestParam(defaultValue = "10") int size,
                           @RequestParam(defaultValue = "") String sort,
                           @RequestParam(defaultValue = "asc") String order,
                           @RequestParam(defaultValue = "{}") String filters,
                           @RequestParam(defaultValue = "{}") String exact) {
        return store.list(pageId, new RecordQuery(json, q, filters, exact), page, size, sort, order);
    }

    @PostMapping("/events")
    public Map<String, Boolean> event(@RequestBody ObjectNode event) {
        store.event(event);
        return OK;
    }

    @GetMapping("/logs")
    public ObjectNode logs(@RequestParam(defaultValue = "") String pageId,
                           @RequestParam(defaultValue = "") String action,
                           @RequestParam(defaultValue = "") String client,
                           @RequestParam(defaultValue = "1") int page,
                           @RequestParam(defaultValue = "30") int size) {
        return store.logs(pageId,action,client,page,size);
    }

    @GetMapping("/records/{pageId}/{id}")
    public ObjectNode one(@PathVariable String pageId, @PathVariable String id) {
        return store.record(pageId, id);
    }

    @PostMapping("/records/{pageId}")
    public ObjectNode add(@PathVariable String pageId, @RequestBody ObjectNode row) {
        return store.create(pageId, row);
    }

    @PutMapping("/records/{pageId}/{id}")
    public ObjectNode edit(@PathVariable String pageId, @PathVariable String id, @RequestBody ObjectNode patch) {
        return store.update(pageId, id, patch);
    }

    @DeleteMapping("/records/{pageId}/{id}")
    public Map<String, Boolean> delete(@PathVariable String pageId, @PathVariable String id) {
        store.remove(pageId, id);
        return OK;
    }

    @PostMapping("/batch/{pageId}")
    public Map<String, Boolean> batch(@PathVariable String pageId, @RequestBody ObjectNode changes) {
        store.batch(pageId, changes);
        return OK;
    }

    @PostMapping("/reset")
    public Map<String, Boolean> reset() {
        store.reset();
        return OK;
    }

    @ExceptionHandler(ResponseStatusException.class)
    public ResponseEntity<?> apiError(ResponseStatusException e) {
        return ResponseEntity.status(e.getStatus()).body(Collections.singletonMap("message", e.getReason()));
    }

    @ExceptionHandler({HttpMessageNotReadableException.class, MethodArgumentTypeMismatchException.class})
    public ResponseEntity<?> invalidParameter() {
        return ResponseEntity.badRequest().body(Collections.singletonMap("message", "请求体或参数格式错误"));
    }

    @ExceptionHandler(DataAccessException.class)
    public ResponseEntity<?> databaseError() {
        return ResponseEntity.internalServerError().body(Collections.singletonMap("message", "本地数据库操作失败"));
    }
}
