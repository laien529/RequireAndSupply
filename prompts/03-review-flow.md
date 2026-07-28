任务：实现 Submission、Review Round、Review Issue 与批准发布流程。

必须遵守：

- Submission 内容不可覆盖，修改创建新版本。
- Request Revision 必须至少有一个结构化 Issue。
- Issue 必须关联 Requirement Snapshot/requirementCode；没有关联时需显式标识并解释。
- 新 Submission 不能自动关闭全部 Issue。
- 商家验证解决结果后才能关闭 Issue。
- Critical 或强制需求相关 Issue 未关闭时不能批准发布。
- Review history 和 Issue events 只追加。

实现核心 API、DTO、OpenAPI、权限、事务、事件和测试。
