package local.energy;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;

import java.math.BigDecimal;
import java.util.Comparator;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

import static local.energy.DemoStore.badRequest;

// Local demo pages are small. Match their flat, heterogeneous fields in memory.
class RecordQuery {
    private final ObjectMapper json;
    private final String query;
    private final Map<String, String> filters;
    private final Map<String, String> exact;

    RecordQuery(ObjectMapper json, String q, String rawFilters, String rawExact) {
        this.json = json;
        this.query = normalize(q);
        this.filters = parse("filters", rawFilters, false);
        this.exact = parse("exact", rawExact, true);
    }

    private Map<String, String> parse(String parameter, String raw, boolean fullMatch) {
        Map<String, String> values = new HashMap<>();
        try {
            JsonNode parsed = json.readTree(raw);
            if (!parsed.isObject()) throw badRequest(parameter + " 应为 JSON 对象");
            parsed.fields().forEachRemaining(entry -> {
                if (!entry.getValue().isValueNode()) throw badRequest("筛选条件只支持单个字段值");
                String value = entry.getValue().asText("");
                if (!value.trim().isEmpty()) values.put(entry.getKey(), fullMatch ? value : normalize(value));
            });
        } catch (JsonProcessingException e) {
            throw badRequest(parameter + " 应为 JSON 对象");
        }
        return values;
    }

    ObjectNode apply(List<ObjectNode> rows, int page, int size, String sort, String order) {
        if (page < 1 || size < 1 || size > 1000) throw badRequest("页码最小为 1，每页条数应在 1 至 1000 之间");
        if (!"desc".equalsIgnoreCase(order) && !"asc".equalsIgnoreCase(order)) {
            throw badRequest("排序方式应为 asc 或 desc");
        }
        rows.removeIf(row -> !matches(row));
        if (!sort.isEmpty()) {
            Comparator<ObjectNode> byField = (a, b) -> compare(a.path(sort), b.path(sort));
            rows.sort("desc".equalsIgnoreCase(order) ? byField.reversed() : byField);
        }
        int start = (int) Math.min(rows.size(), (long) (page - 1) * size);
        ObjectNode result = json.createObjectNode().put("total", rows.size());
        result.putArray("items").addAll(rows.subList(start, Math.min(start + size, rows.size())));
        return result;
    }

    private static String normalize(String value) {
        return value.trim().toLowerCase(Locale.ROOT);
    }

    private boolean matches(ObjectNode row) {
        for (Map.Entry<String, String> filter : exact.entrySet()) {
            if (!filter.getValue().equals(row.path(filter.getKey()).asText(""))) return false;
        }
        for (Map.Entry<String, String> filter : filters.entrySet()) {
            if (!normalize(row.path(filter.getKey()).asText("")).contains(filter.getValue())) return false;
        }
        if (query.isEmpty()) return true;
        for (JsonNode value : row) {
            if (normalize(value.asText("")).contains(query)) return true;
        }
        return false;
    }

    private static int compare(JsonNode left, JsonNode right) {
        String a = left.asText("");
        String b = right.asText("");
        BigDecimal x = number(a);
        BigDecimal y = number(b);
        if (x != null && y != null) return x.compareTo(y);
        if (x != null) return -1;
        if (y != null) return 1;
        return a.compareToIgnoreCase(b);
    }

    private static BigDecimal number(String text) {
        try {
            return new BigDecimal(text);
        } catch (NumberFormatException e) {
            return null;
        }
    }
}
