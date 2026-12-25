package local.energy;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.JsonNodeFactory;
import org.springframework.jdbc.core.JdbcTemplate;

import java.math.BigInteger;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.Base64;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Store one typed field per cell. A missing field has no row; an explicit null has type "null". */
final class Scalar {
    private static final JsonNodeFactory JSON = JsonNodeFactory.instance;
    private static final Pattern IMAGE = Pattern.compile("^data:(image/(?:png|jpeg|gif|webp));base64,");
    final String type;
    final Object value;
    private final String image;

    private Scalar(String type, Object value, String image) {
        this.type = type;
        this.value = value;
        this.image = image;
    }

    static Scalar of(JsonNode cell) {
        if (cell == null) return new Scalar(null, null, null);
        if (cell.isNull()) return new Scalar("null", null, null);
        if (cell.isBoolean()) return new Scalar("boolean", cell.booleanValue() ? 1 : 0, null);
        if (cell.isIntegralNumber()) {
            if (cell.canConvertToLong()) return new Scalar("integer", cell.longValue(), null);
            return new Scalar("bigint", cell.asText(), null);
        }
        if (cell.isFloatingPointNumber()) return new Scalar("decimal", cell.doubleValue(), null);
        if (!cell.isTextual()) throw DemoStore.badRequest("业务字段只支持单个值");
        String text = cell.textValue();
        if (text.startsWith("data:image/") && IMAGE.matcher(text).find()) {
            return new Scalar("attachment", null, text);
        }
        return new Scalar("text", text, null);
    }

    Object auditValue() {
        return image == null ? value : "[图片]";
    }

    Long saveAttachment(JdbcTemplate db) {
        if (image == null) return null;
        Matcher matcher = IMAGE.matcher(image);
        if (!matcher.find()) throw new IllegalArgumentException("无法识别图片类型");
        byte[] data;
        try {
            data = Base64.getDecoder().decode(image.substring(matcher.end()));
        } catch (IllegalArgumentException error) {
            throw DemoStore.badRequest("图片编码无效");
        }
        String mediaType = matcher.group(1);
        String key;
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            digest.update(mediaType.getBytes(java.nio.charset.StandardCharsets.UTF_8));
            key = String.format("%064x", new BigInteger(1, digest.digest(data)));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
        db.update("INSERT OR IGNORE INTO oss_attachments(media_type,content,byte_count,sha256) VALUES(?,?,?,?)",
                mediaType, data, data.length, key);
        return db.queryForObject("SELECT attachment_id FROM oss_attachments WHERE sha256=?", Long.class, key);
    }

    static JsonNode read(String type, String text) {
        switch (type) {
            case "text": return JSON.textNode(text);
            case "null": return JSON.nullNode();
            case "integer":
                long n = Long.parseLong(text);
                if (n >= Integer.MIN_VALUE && n <= Integer.MAX_VALUE) return JSON.numberNode((int) n);
                return JSON.numberNode(n);
            case "bigint": return JSON.numberNode(new BigInteger(text));
            case "decimal": return JSON.numberNode(Double.parseDouble(text));
            case "boolean": return JSON.booleanNode("1".equals(text) || "true".equals(text));
            default: throw new IllegalStateException("不支持的字段类型 " + type);
        }
    }
}
