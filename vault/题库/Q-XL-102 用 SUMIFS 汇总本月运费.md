---
id: q-xl-102
title: 用 SUMIFS 汇总本月运费
type: 问答
subject: Excel
minutes: 15
knowledge:
  - "[[已整理笔记/Excel/Excel 公式 LET IFS 与 SUMIFS#SUMIF 与 SUMIFS 条件汇总]]"
source: 自制
---

## 题干

A 列是带时间的签收日期、B 列承运商、C 列状态、D 列运费。G2 为承运商、G3 为月初。写出汇总该月「已签收」运费的公式，说明如何验证月末。

## 参考答案

~~~excel
=SUMIFS(D2:D100,B2:B100,G2,C2:C100,"已签收",A2:A100,">="&G3,A2:A100,"<"&EDATE(G3,1))
~~~

## 解析

分别放入本月最后一天 23:59 与下月第一天 00:00 的记录，预期只纳入前一行。
