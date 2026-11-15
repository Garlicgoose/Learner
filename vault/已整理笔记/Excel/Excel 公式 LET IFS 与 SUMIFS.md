# Excel 公式：LET、IFS 与 SUMIFS

## SUMIF 与 SUMIFS 条件汇总

假设运单表 A 列是日期，B 列是承运商，C 列是状态，D 列是数值运费。`SUM` 做整段求和，`SUMIF` 加一个条件，`SUMIFS` 加多个同时满足的条件。`SUMIFS` 的求和范围在第一个参数，条件用范围和条件成对写，并对齐每段的起止行。

~~~excel
=SUMIF(B2:B100,"A",D2:D100)
=SUMIFS(D2:D100,B2:B100,"A",C2:C100,"已签收")
~~~

月度范围用 `">="&起始日` 与 `"<"&下月起始日`，可包含月末带时分秒的数据。 `注：这里的 SUMS 按 SUM、SUMIF、SUMIFS 这一组理解。`

练习：[[题库/Q-XL-102 用 SUMIFS 汇总本月运费|搭出本月公式]]

## LET 与 IFS 把汇总变成业务判断

~~~excel
=LET(fee,SUMIFS(D2:D100,B2:B100,"A",C2:C100,"已签收"),IFS(fee>=1000,"超额",fee>=800,"接近预算",TRUE,"正常"))
~~~

`LET` 给中间结果命名，最后一个参数返回结果。`IFS` 返回第一个为真的条件对应的结果。阈值重叠时先检查更严格的条件，并用 `TRUE` 放默认分支。试 799、800、999、1000 四个值，检查边界归类。

练习：[[题库/Q-XL-103 排查 IFS 阈值顺序|排查阈值顺序]]

来源：[LET](https://support.microsoft.com/en-us/excel/functions/let-function) · [IFS](https://support.microsoft.com/en-us/excel/functions/ifs-function) · [SUMIFS](https://support.microsoft.com/en-us/excel/sum-values-based-on-multiple-conditions)
