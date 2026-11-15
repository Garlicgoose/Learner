# Excel 查找位置：XMATCH 与 MATCH

## 先定位，再取值

查找 IA02 在 A2:A5 的位置。如果第一格 A2 就是 IA02，结果是 **1**。需要取该行 B 列的内容时，把位置交给 `INDEX(B2:B5,位置)`，两段范围要从同一行开始。

~~~excel
=MATCH(E2,A2:A5,0)
=XMATCH(E2,A2:A5)
=INDEX(B2:B5,XMATCH(E2,A2:A5,0,-1))
~~~

第一条显式精确匹配。第二条默认精确、从首项向后。第三条精确匹配、从末项向前，适合找最后出现的重复运单。 `注：最后出现只说明位置最靠后。要把它当成最新事件，先确认数据按时间升序排列。`

## 默认值与边界

`MATCH` 省略第三参时默认 `1`，按升序列表做近似匹配；做业务编码定位时写 `0`。`XMATCH` 的匹配模式和搜索模式是两个参数。精确找不到会得到 `#N/A`；业务需要显示提示时用 `IFNA` 明确处理。二分搜索要求正确排序，常规小表用顺序搜索即可。

小练习：造一个重复编号、一个缺失编号，分别核对首匹配、末匹配和缺失值。

练习：[[题库/Q-XL-101 重复运单的最后一次匹配|找最后一次匹配]]

来源：[MATCH](https://support.microsoft.com/en-us/excel/functions/match-function) · [XMATCH](https://support.microsoft.com/en-gb/excel/functions/xmatch-function)
