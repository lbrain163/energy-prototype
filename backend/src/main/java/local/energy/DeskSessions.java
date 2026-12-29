package local.energy;

import org.springframework.http.HttpStatus;
import org.springframework.util.StringUtils;
import org.springframework.web.server.ResponseStatusException;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * 同一浏览器内切换演示岗位，共享 WO2290 的交接进度。与生产身份和真实设备隔离。
 * 单实例保留最近使用的演示，重启或淘汰后从头开始。仅在锁内检查和转移状态，不等待模型响应。
 */
final class DeskSessions {
    private static final int MAX_DESKS = 1024;
    private static final int MAX_EVENTS = 48;
    private static final List<String> ROLES = Arrays.asList("lead", "dispatch", "field");

    // 展示给当前岗位的动作和提交时允许的动作共用同一张表。
    private enum Step {
        REQUEST("request", "lead", "new", "requested"),
        ASSIGN("assign", "dispatch", "requested", "assigned"),
        SUBMIT("submit", "field", "assigned", "submitted"),
        APPROVE("approve", "dispatch", "submitted", "closed"),
        REJECT("reject", "dispatch", "submitted", "assigned"),
        RESET("reset", "lead", "closed", "new");

        final String action, role, from, to;

        Step(String action, String role, String from, String to) {
            this.action = action;
            this.role = role;
            this.from = from;
            this.to = to;
        }

        boolean allowed(Desk desk) {
            return role.equals(desk.role) && from.equals(desk.stage);
        }
    }

    private static final class Desk {
        String role = "lead";
        String stage = "new";
        long version = System.currentTimeMillis();
        final List<Map<String, Object>> events = new ArrayList<>();

        // 上游通用问答无法按站点或工单裁剪资料，限定范围的岗位只使用本地任务。
        boolean canUsePlatformChat() {
            return role.equals("lead");
        }

        Map<String, Object> view() {
            boolean visible = !role.equals("field") || !(stage.equals("new") || stage.equals("requested"));
            List<String> actions = new ArrayList<>();
            for (Step step : Step.values()) {
                if (step.allowed(this)) actions.add(step.action);
            }
            Map<String, Object> snapshot = new LinkedHashMap<>();
            snapshot.put("role", role);
            snapshot.put("version", version);
            snapshot.put("visible", visible);
            snapshot.put("platformChat", canUsePlatformChat());
            snapshot.put("stage", visible ? stage : "new");
            snapshot.put("actions", actions);
            snapshot.put("events", visible ? new ArrayList<>(events) : Collections.emptyList());
            return snapshot;
        }
    }

    private final Map<String, Desk> desks = new LinkedHashMap<String, Desk>(16, 0.75f, true) {
        @Override protected boolean removeEldestEntry(Map.Entry<String, Desk> eldest) {
            return size() > MAX_DESKS;
        }
    };

    private Desk desk(String browser) {
        return desks.computeIfAbsent(browser, ignored -> new Desk());
    }

    synchronized Map<String, Object> snapshot(String browser) {
        return desk(browser).view();
    }

    synchronized Map<String, Object> switchTo(String browser, String role) {
        if (!ROLES.contains(role)) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "请选择有效的演示岗位");
        Desk desk = desk(browser);
        if (!role.equals(desk.role)) {
            desk.role = role;
            desk.version++;
        }
        return desk.view();
    }

    private Desk checkedDesk(String browser, String role, long version) {
        Desk desk = desks.get(browser);
        if (desk == null || desk.version != version) {
            throw new ResponseStatusException(HttpStatus.CONFLICT, "岗位或任务进度已变化，请刷新后重试");
        }
        if (!desk.role.equals(role)) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "当前演示岗位不匹配，请重新选择");
        }
        return desk;
    }

    synchronized void checkChat(String browser, String role, long version) {
        if (!checkedDesk(browser, role, version).canUsePlatformChat()) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "当前岗位仅支持授权范围内的本地任务");
        }
    }

    synchronized Map<String, Object> act(String browser, String role, long version, String action, String note) {
        Desk desk = checkedDesk(browser, role, version);
        for (Step step : Step.values()) {
            if (!step.action.equals(action) || !step.allowed(desk)) continue;
            if (note.length() > 500) throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "交接说明不能超过 500 字");
            if ((step == Step.SUBMIT || step == Step.REJECT) && !StringUtils.hasText(note)) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "请填写处理结果或退回原因");
            }
            if (step == Step.RESET) {
                desk.events.clear();
            } else {
                Map<String, Object> event = new LinkedHashMap<>();
                event.put("role", desk.role);
                event.put("action", step.action);
                event.put("note", note.trim());
                event.put("at", System.currentTimeMillis());
                if (desk.events.size() >= MAX_EVENTS) desk.events.remove(0);
                desk.events.add(event);
            }
            desk.stage = step.to;
            desk.version++;
            return desk.view();
        }
        throw new ResponseStatusException(HttpStatus.FORBIDDEN, "当前岗位或工单阶段不允许此操作");
    }
}
