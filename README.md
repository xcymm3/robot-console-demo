# Robot Console Demo

基于 `@tres-insight/core` 实现的 AMR 巡检避障上位机原型。

这个项目不是机器人底层控制系统，而是一个前端业务 Demo：它用独立业务项目验证 Tres-Insight 组件库在机器人上位机场景中的可复用性，重点展示任务下发、遥测状态、3D 可视化、障碍物告警和绕障重规划闭环。

## 演示占位

后续可以把下面的占位块替换成截图或 GIF。

```text
[截图占位 1] 上位机主界面总览
建议替换为：docs/images/console-overview.png
展示内容：中间 3D 场景/右侧状态面板/底部任务、路径、告警和传感器区域
```

```text
[GIF 占位 2] 避障闭环演示
建议替换为：docs/images/avoidance-flow.gif
展示内容：前往 A 点 -> 检测障碍物 -> 停车告警 -> 生成绕障路线 -> 到达目标
```

```text
[截图占位 3] 组件库集成说明
建议替换为：docs/images/tres-insight-integration.png
展示内容：RobotViewport + RobotModelViewer + SensorField 的组合渲染效果
```

## 项目定位

```text
Tres-Insight
  组件库项目
  提供 RobotViewport / RobotModelViewer / SensorField 等 3D 可视化组件

Robot Console Demo
  独立业务项目
  负责任务下发、状态管理、mock WebSocket、障碍物告警和绕障流程
```

当前 Demo 通过本地依赖接入组件库：

```json
{
  "dependencies": {
    "@tres-insight/core": "file:../Tres-Insight/packages/tres-insight"
  }
}
```

## 核心演示流程

```text
AMR 初始待命
  -> 用户选择前往 A 点或 B 点
  -> 上位机下发任务
  -> mock WebSocket 推送机器人位置、速度、电量、传感器状态
  -> AMR 沿路径移动
  -> 前向激光雷达检测到障碍物
  -> 机器人进入安全停车状态
  -> 障碍物告警面板显示事件和距离
  -> 用户点击“生成绕障路线”
  -> 状态机生成安全绕行路径
  -> AMR 沿新路径继续移动并到达目标点
  -> 用户可下发“回到起点”
```

## 当前功能

- 真实业务系统风格的单车 AMR 上位机界面
- 中间 3D 场景使用 `@tres-insight/core` 渲染
- 支持前往 A 点、前往 B 点、回到起点
- 支持暂停和继续任务
- 模拟 WebSocket 遥测数据流
- 可执行机器人状态机：`idle`、`moving`、`blocked`、`rerouting`、`arrived`
- 实时刷新电量、速度、信号、温度、当前位置、任务状态
- 常驻地图障碍物显示
- 接近障碍物后升级为告警事件
- 障碍物告警面板负责触发“生成绕障路线”
- 路径规划面板显示剩余距离、总距离、预计到达时间和路径点
- 点击 3D 机器人部件显示部件详情
- 点击 3D 障碍物或告警行显示障碍物详情
- 支持中英文切换，默认中文

## 技术栈

- Vue 3
- TypeScript
- Vite
- TresJS / Three.js
- `@tres-insight/core`
- lucide-vue-next

## 架构说明

```text
src/App.vue
  上位机页面编排
  组合 3D 场景、状态面板、任务进度、路径规划、障碍物告警和传感器状态

src/stores/robotFleet.ts
  业务 store
  连接 mock runtime，暴露机器人状态、任务、路径、告警、传感器和命令日志

src/mocks/mockRobotRuntime.ts
  mock WebSocket + 可执行状态机
  模拟 AMR 移动、阻塞、重规划、到达和遥测推送

src/adapters/tresInsightScene.ts
  Tres-Insight 适配层
  将业务状态转换为 sceneConfig / robotConfig / sensorFieldConfig

src/data/
  初始机器人、地图目标点、静态障碍物和传感器数据

src/i18n/consoleI18n.ts
  中英文 UI 文案和动态业务文本翻译
```

## 与 Tres-Insight 的边界

Demo 只使用 Tres-Insight 的 3D 渲染能力：

```vue
<RobotViewport :config="sceneConfig">
  <RobotModelViewer :config="robotConfig" />
  <SensorField :config="sensorFieldConfig" />
</RobotViewport>
```

业务状态由 Demo 自己维护：

- 任务下发在 `robot-console-demo` 中实现
- mock WebSocket 在 `robot-console-demo` 中实现
- 状态机在 `robot-console-demo` 中实现
- 障碍物告警和绕障流程在 `robot-console-demo` 中实现
- `src/adapters/tresInsightScene.ts` 只做配置转换，不保存业务状态

Tres-Insight 的职责是：

- 渲染 3D 场景
- 渲染机器人模型
- 渲染传感器范围
- 渲染路径、障碍物和安全包络
- 抛出部件、障碍物等 3D 点击事件

## 障碍物与绕障说明

当前 Demo 使用业务层 mock 数据模拟障碍物和传感器事件：

- 静态障碍物来自 `src/data/staticObstacles.ts`
- 初始状态作为本地地图障碍物显示
- 机器人接近障碍物后，由 mock runtime 升级为前向激光雷达告警
- 触发告警后机器人停车，等待用户点击“生成绕障路线”
- 重规划逻辑会校验机器人安全圈和障碍物安全圈，避免路径穿过障碍物

这部分用于展示前端上位机业务闭环，不代表真实 SLAM、导航栈或机器人底层避障算法。

## 本地运行

安装依赖：

```bash
npm install
```

启动开发服务器：

```bash
npm run dev -- --host 127.0.0.1 --port 5176
```

访问：

```text
http://localhost:5176/
```

构建检查：

```bash
npm run build
```

## 演示建议

面试演示时建议按这个顺序操作：

1. 打开页面，说明这是独立业务上位机项目。
2. 说明 3D 场景由 Tres-Insight 组件库渲染。
3. 点击“前往 A 点”或“前往 B 点”。
4. 观察 AMR 移动、路径、速度、电量和传感器状态变化。
5. 等待障碍物告警出现，说明 mock WebSocket 推送了感知事件。
6. 点击“生成绕障路线”。
7. 观察 AMR 沿新路径继续移动并到达目标。
8. 点击“回到起点”，展示完整任务闭环。

## 简历描述参考

```text
Robot Console Demo：基于 Tres-Insight 实现的 AMR 巡检避障上位机原型。
使用 Vue3 + TypeScript + TresJS 构建机器人 3D 可视化界面，模拟任务下发、遥测数据流、障碍物告警、安全停车和绕障重规划流程。
通过独立业务项目验证组件库的可复用性，将 3D 渲染能力与业务状态机、mock WebSocket 和交互流程解耦。
```

## 后续可扩展方向

- 接入真实 WebSocket / ROS Bridge / 机器人 SDK
- 增加真实地图、点云或视频流面板
- 支持多机器人列表和机器人切换
- 增加任务历史、告警确认和审计日志
- 将 mock 路径规划替换为更真实的路径规划服务
