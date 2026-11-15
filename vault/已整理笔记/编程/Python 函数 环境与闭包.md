# Python 函数、环境与闭包

## 用环境图预测闭包

调用函数时创建一帧，参数绑定到当前实参。函数对象记住定义时的词法环境；后来调用它时，新的局部帧沿定义环境查找自由变量。

~~~python
def above(limit):
    def accept(weight):
        return weight >= limit
    return accept

heavy = above(20)
all_items = above(0)
assert heavy(10) is False
assert all_items(10) is True
~~~

`above` 的两次调用各创建自己的 `limit` 绑定。`heavy` 与 `all_items` 各自保留了定义它的那一帧。 `注：闭包记住的是对绑定的访问。对循环里生成的函数，几个函数可能读取同一个后来改变的循环变量。`

## 从执行走向抽象

高阶函数接收或返回函数。它可以把“怎么筛”与“怎么遍历”分开，例如把 `above(20)` 交给一个筛选过程。测试时先确认单个策略，再测试传入策略之后的遍历。

练习：[[题库/Q-PY-101 写一个运单运费规则工厂|代码题：运费规则工厂]]

课程地图：[[已整理笔记/编程/CS61A Python 学习框架|CS61A Python 学习框架]]
