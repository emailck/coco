# coco｜Universe 资产结构设计

## 当前目标

让 universe 资产从“能存”升级成“开始有明确类型结构”。

## 当前已支持类型
- character
- creature
- place
- rule
- story

## 当前做法

### 1. 引入类型归一化
通过 `normalizeUniverseAssetType()` 保证：
- 非法类型不会污染数据
- 未识别类型自动回退到 `story`

### 2. universe 列表返回 grouped 结构
除了原始 `assets` 列表，还额外返回：
- grouped.character
- grouped.creature
- grouped.place
- grouped.rule
- grouped.story

这样 App 以后可以直接按类型展示，而不必在客户端自己重复分类。

## 当前一句话

> universe 资产开始从“只有一张表”走向“有结构的世界资产层”。
