---
id: q-xl-103
title: 排查 IFS 阈值顺序
type: 问答
subject: Excel
minutes: 15
knowledge:
  - "[[已整理笔记/Excel/Excel 公式 LET IFS 与 SUMIFS#LET 与 IFS 把汇总变成业务判断]]"
source: 自制
---

## 题干

公式 `=LET(fee,1000,IFS(fee>=800,"接近预算",fee>=1000,"超额",TRUE,"正常"))` 会得到什么？怎么调整？

## 参考答案

得到「接近预算」。把 `fee>=1000,"超额"` 放到 `fee>=800,"接近预算"` 前面。

## 解析

两个条件都为真时，IFS 返回第一组结果。LET 最后一项为最终结果。
