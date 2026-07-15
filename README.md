# Robot Console Demo

基于 `@xcymm3/tres-insight` 实现的移动机器人 3D 上位机演示项目。

**网页演示：** [robot-console-demo.onrender.com](https://robot-console-demo.onrender.com)

**组件库：** [@xcymm3/tres-insight](https://www.npmjs.com/package/@xcymm3/tres-insight)

这个项目的主要目标是验证 机器人3D组件库Tres-Insight 可以被独立 Vue 业务项目接入，并展示机器人模型、传感器范围、路径、障碍物和安全包络等组件能力。项目中的遥测和避障逻辑均为前端 mock，不代表真实 SLAM 或导航系统。

## 界面总览

页面以移动端操作为主：3D 场景占据主要区域，设备状态显示在顶部，车型切换、暂停和继续按钮在底部工具栏。

![上位机主界面总览](docs/images/console-overview.png)

## 核心演示

```text
用户点击地图目标
  -> 上位机下发 mock 任务
  -> 机器人沿直线路径移动
  -> 路线与障碍物安全圈相交时停车
  -> 用户点击“生成绕障路线”
  -> 上位机在障碍物安全圈外围生成候选路径点
  -> 从地图边界内选择最短无碰撞路线
  -> 机器人继续移动并到达目标
```

下面的动图展示了目标下发、障碍物告警和简单绕障的交互闭环。

![避障闭环演示](docs/images/avoidance-flow.gif)

## Tres-Insight 集成

Demo 使用三个核心组件组合 3D 场景：

```vue
<RobotViewport :config="sceneConfig">
  <RobotModelViewer :config="robotConfig" />
  <SensorField :config="sensorFieldConfig" />
</RobotViewport>
```

- `RobotViewport`：提供 Three.js/TresJS 渲染容器、相机和场景交互。
- `RobotModelViewer`：渲染车型预设、自定义部件、选中状态和机器人安全圈。
- `SensorField`：渲染传感器范围、路径、障碍物、检测点和障碍物安全圈。

![Tres-Insight 组件集成效果](docs/images/tres-insight-integration.gif)

## 功能范围

- 点击 3D 地图选择任意可通行目标。
- 可通行地图边界与寻路范围同步显示。
- 三种自定义车型预设切换。
- 暂停、继续、返回起点和重置任务。
- mock WebSocket 遥测数据流。
- 电量、速度、信号和任务状态实时刷新。
- 部件、传感器和障碍物点击详情。
- 障碍物告警弹窗和安全圈绕障操作。
- 中英文切换，默认中文。
- 桌面端和移动端响应式布局。

## 项目边界

Tres-Insight 负责可复用的 3D 表现能力：

- 场景和相机。
- 机器人模型与自定义外观。
- 传感器探测范围。
- 路径、障碍物和安全包络。
- 3D 部件与障碍物点击事件。

Robot Console Demo 负责演示所需的业务状态：

- 任务下发和运行状态。
- mock WebSocket 遥测。
- 机器人位置和朝向更新。
- 简单路线碰撞判断与绕障。
- 告警弹窗、语言和页面交互。

主要代码位置：

```text
src/App.vue
  页面和交互编排

src/adapters/tresInsightScene.ts
  将业务状态转换为 Tres-Insight 配置

src/mocks/mockRobotRuntime.ts
  mock 遥测、移动状态和候选路径点绕障逻辑

src/data/
  地图目标、三类静态障碍物和机器人初始数据
```

## 避障实现说明

Demo 不包含真实 SLAM、导航网格、动态障碍物预测或底盘控制。当前逻辑用于稳定展示组件与业务状态的协作：

1. 使用机器人安全半径与障碍物安全半径判断直线路径是否相交。
2. 相交时让机器人停在安全圈边界前。
3. 重规划时在静态障碍物安全圈外围生成候选路径点。
4. 只连接位于可通行边界内、且不穿过任何安全圈的路径段。
5. 从候选路径中选择总距离最短的一条继续行驶。

地图只保留三个分散障碍物，分别展示箱体、圆柱和球体形状。

## 技术栈

- Vue 3
- TypeScript
- Vite
- TresJS / Three.js
- `@xcymm3/tres-insight`
- lucide-vue-next

## 本地运行

项目通过 npm 使用已发布的 Tres-Insight 组件库：

```json
{
  "dependencies": {
    "@xcymm3/tres-insight": "^0.2.0"
  }
}
```

安装并启动：

```bash
npm install
npm run dev -- --host 127.0.0.1 --port 5176
```

构建检查：

```bash
npm run build
```
