# SPEC-PRD.md — 面向 AI 协作的规格说明书模板（Spec-Driven PRD）

> 原则：**写给 AI 看的 PRD 必须消灭形容词，全部落到可执行契约与可证伪验收标准。**  
> 禁止写「体验流畅、智能识别、合理展示」；必须写清楚输入字段、状态机、边界条件与失败错误码。

---

## 1. 需求元信息

| 字段 | 内容 |
| --- | --- |
| **需求编号 / 名称** | `[例如：FD-001 工单提交与多级审批闭环]` |
| **所属限界上下文** | `[例如：ticket（工单域）]` |
| **负责人 / 版本** | `[姓名 / v1.0 / YYYY-MM-DD]` |
| **关联架构文档** | `ARCHITECTURE-DESIGN.md` |

---

## 2. 业务目标与显式非目标（防 AI 擅自加戏）

### 2.1 本次必须解决的核心问题（Goals）
1. `[用一句话描述要打通的端到端业务闭环，例如：支持经办人创建工单、审批人通过/驳回，并记录不可变审计日志]`
2. `[核心量化约束，例如：并发审批同一工单时，必须通过乐观锁保证只有一个审批成功，后到者收到 409 Conflict]`

### 2.2 明确不做的范围（Non-Goals / Out of Scope）
> 非常重要：明确列出不做的内容，防止 AI 过度设计或顺手改动无关模块。
- [ ] 不在本期引入自然语言自动分类或 AI 自动审批
- [ ] 不在本期实现邮件/短信推送网关（仅预留审计事件）
- [ ] 不修改现有权限模型与历史数据表结构

---

## 3. 角色、状态机与核心不变量（Invariants）

### 3.1 涉及角色与权限
| 角色 | 允许操作 | 禁止操作 |
| --- | --- | --- |
| `REQUESTER`（提交人） | 创建草稿、提交审批、查看本人发起工单 | 审批自己的工单、修改已审批工单 |
| `APPROVER`（审批人） | 批准（Approve）、驳回（Reject，必填原因） | 删除工单、跳过 `SUBMITTED` 直接批准草稿 |

### 3.2 强类型状态机（严禁中文字符串硬编码判断）
```text
DRAFT --(submit)--> SUBMITTED --(approve)--> APPROVED (终态)
                        |
                        +--(reject, reason required)--> REJECTED (终态)
```

### 3.3 业务不变量（任何入口都不可破坏）
1. `title` 必填，去首尾空格后长度必须在 `1..120` 字符之间。
2. 仅处于 `SUBMITTED` 状态的工单允许执行 `approve` 或 `reject`；终态（`APPROVED` / `REJECTED`）不可逆转。
3. 执行 `reject` 时，`reason` 必填且长度 `>= 5` 字符，否则返回 `400 Bad Request`。
4. 每次状态变更必须校验乐观锁版本号 `version`，版本不匹配直接返回 `409 Conflict` 且不写脏数据。

---

## 4. 接口与数据契约（API / Schema Contract）

### 4.1 示例接口：`POST /api/v1/tickets/{ticketId}/approve`

- **请求体（JSON）**：
  ```json
  {
    "expectedVersion": 1,
    "comment": "核验通过，准予执行"
  }
  ```
- **成功响应（`200 OK`）**：
  ```json
  {
    "ticketId": "TK-2026-0001",
    "status": "APPROVED",
    "version": 2,
    "approvedBy": "approver-01",
    "approvedAt": "2026-12-08T09:30:00Z"
  }
  ```
- **确定性错误码表**：
  | HTTP 状态 | `errorCode` | 触发条件 |
  | --- | --- | --- |
  | `400` | `INVALID_TRANSITION` | 工单不在 `SUBMITTED` 状态 |
  | `403` | `FORBIDDEN_SELF_APPROVAL` | 审批人与提交人为同一人 |
  | `404` | `TICKET_NOT_FOUND` | `ticketId` 不存在 |
  | `409` | `VERSION_CONFLICT` | `expectedVersion` 与当前持久化版本不一致 |

---

## 5. 可验证验收标准（Acceptance Criteria）

> 每条场景必须能直接翻译成自动化测试（单测 / 集成测试 / 黑盒 Smoke Test）。

- **AC-01 正常审批持久化闭环**
  - **Given** 存在一条状态为 `SUBMITTED`、`version = 1` 的工单
  - **When** 角色为 `APPROVER` 的其他用户调用批准接口，传入 `expectedVersion = 1`
  - **Then** 返回 `200 OK`，状态变为 `APPROVED`，`version` 递增为 `2`；重新查询数据库与刷新页面后仍为 `APPROVED`
- **AC-02 并发冲突防覆盖**
  - **Given** 工单当前 `version = 2`
  - **When** 另一客户端携带旧版本 `expectedVersion = 1` 调用审批接口
  - **Then** 返回 `409 VERSION_CONFLICT`，数据库记录保持不变
- **AC-03 非法驳回拦截**
  - **Given** 工单状态为 `SUBMITTED`
  - **When** 审批人调用驳回接口但 `reason` 为空字符串或全空格
  - **Then** 返回 `400`，工单状态保持 `SUBMITTED`
- **AC-04 禁止自审防线**
  - **Given** 工单由用户 `u-100` 创建并提交
  - **When** 用户 `u-100` 尝试批准该工单
  - **Then** 返回 `403 FORBIDDEN_SELF_APPROVAL`

---

## 6. 任务切片计划（喂给 AI 的原子工单）

| 切片 | 目标 | 允许修改范围 | 验证命令 |
| --- | --- | --- | --- |
| Slice 1 | 纯领域状态机 + 不变量单测 | `domain/` + `domain` 测试 | 领域单测毫秒级全绿 |
| Slice 2 | 应用用例 + 端口接口 + 内存桩单测 | `application/` | 用例单测全绿 |
| Slice 3 | 数据库适配器 + SQL 迁移 + 真实库测试 | `infrastructure/` + `migrations/` | 集成测试全绿 |
| Slice 4 | HTTP 接口 + 前端联调 + 架构与反作弊门禁 | `bootstrap/` + `frontend/` | ArchUnit + Guard + Smoke 全绿 |
