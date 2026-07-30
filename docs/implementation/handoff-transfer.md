# 未提交阶段状态的任务交接协议

本仓库在多个 Phase 尚未提交时，**Git log 不是当前实现基线**。新 Codex worktree 默认只从项目默认分支创建；它不会自动继承另一个 worktree 的未提交文件。每次跨任务交接必须先完成本协议，随后才能运行质量门禁或修改业务代码。

## 1. 指定唯一源工作树

上一阶段完成者在交接消息中必须给出源工作树的绝对路径、完成 Phase 和对应 handoff 文件。例如：

```text
source: /absolute/path/to/phase-7-worktree
required handoff: docs/implementation/phase-7-handoff.md
```

禁止把“项目默认分支”“最近提交”或一个不存在的隐式 working-tree snapshot 视为源。目标任务必须先确认源目录存在、handoff 存在，且 `current-state.md` 的 Current phase 与 handoff 一致。

## 2. 只向干净的新目标同步

目标 worktree 必须刚创建，且尚未产生业务改动。先检查：

```bash
git status --short
```

若目标已有本任务的改动，停止并人工合并；不得用 `reset --hard`、`checkout --` 或带 `--delete` 的同步操作。若目标只是从旧默认分支初始化，可从明确的源目录执行不删除目标额外文件的同步：

```bash
rsync -a --exclude=.git --exclude=node_modules --exclude=dist --exclude=.next \
  /absolute/source-worktree/ /absolute/target-worktree/
```

命令中的两个绝对路径必须在执行前人工核验；不能使用未解析的变量、`~` 或通配符。同步后立即再次检查 `git status --short`，确认前序 Phase 的迁移、API、UI、文档和 handoff 都出现。

## 3. 交接核验门槛

在运行 `pnpm install` 或写新代码前，目标任务必须依次确认：

1. `AGENTS.md`、`current-state.md`、上阶段 `phase-N.md` 和 `phase-N-handoff.md` 均可读。
2. `current-state.md` 声明的完成 Phase 与 handoff 一致。
3. 对应迁移和模块目录存在，例如 Phase 7 必须有 `202607280011_phase7_disputes_operations`、`apps/api/src/disputes/` 和 `docs/openapi/phase-7.yaml`。
4. 同步后再安装锁定依赖，并完整运行质量门禁。

缺少任一项时，只能报告“错误基线”；不得把默认分支的 Phase 0 当作可承接实现，也不得开始重写后续 Phase。

## 4. 长期可靠边界

在得到仓库所有者明确同意时，每个通过门禁的 Phase 应提交到专用交接分支，再从该分支创建下一 worktree。这是跨机器、跨会话和跨任务的唯一 Git 原生可复现交接方式。未提交状态只能按本协议显式同步，不能依赖任务创建工具的默认行为。

仓库提供受控的交接提交命令；它拒绝 detached HEAD、缺失 handoff、未完成状态和未设置数据库 URL，并在暂存/提交前重新运行完整门禁：

```bash
git switch -c codex/phase7-handoff
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/creator_collab \
  pnpm handoff:commit -- 7
```

成功后，下一任务必须从该明确分支创建 worktree，而不是从项目默认分支或另一个未提交工作树创建。脚本仅在所有改动都属于当前已验收 Phase 时使用；混入未经审阅的用户改动时，应先分离或人工审阅，不得自动暂存。
