# Excel 分列与数据类型

## 先判断分隔符还是固定宽度

**分隔符**适用于 `0017,"Hong Kong, China",2026-11-15`：用逗号分隔，双引号是文本限定符，引号内的逗号属于城市名。**固定宽度**适用于 `0017HKG20261115`：按固定位置切成 `0017`、`HKG`、`20261115`。

## Excel 桌面操作顺序

1. 选中源文本这一列，在「数据 → 分列」打开向导。先复制到临时表，或把输出目标指定到有足够空列的位置。
2. 选择「分隔符号」或「固定宽度」。在预览分别检查引号内逗号、连续或尾部空字段，以及定宽切点。连续分隔符代表缺失字段时，保留空字段。
3. 最后一步逐列检查格式。运单号设为**文本**保留前导零，日期按源格式选 YMD、DMY 或 MDY，金额检查小数点和千位分隔约定。
4. 核对列数、行数和三类异常行：编号前导零、字段里有逗号、字段为空。确认右侧数据未被覆盖。

`注：长编号也要设为文本。Excel 将超长纯数字识别为数值时，精度可能已经丢失，事后改格式无法恢复原字符。`

一次性整理用向导，有公式且希望输入变化时自动重算可用 `TEXTSPLIT`。每周导入相同结构文件时，可在 Power Query 把分割和列类型保存为可刷新步骤。

练习：[[题库/Q-XL-104 分列时保留编号与引号内容|分列并保留原值]]

来源：[Microsoft 分列向导](https://support.microsoft.com/en-us/excel/get-started/split-text-into-different-columns-with-the-convert-text-to-columns-wizard) · [TEXTSPLIT](https://support.microsoft.com/en-us/excel/functions/textsplit-function)
