---
title: '[译] Zig、C、Rust 和 Go：各自适合什么工作'
date: 2026-12-16
topic: '技术'
excerpt: '四种语言横向对比，给出各自的适用场景与选择顺序。'
isOriginal: false
author: 'Mihalis Tsoukalos'
tags:
  - 'C'
  - 'Rust'
  - 'Go'
  - 'Zig'
  - '编程语言'
  - '翻译'
---

> 原文：Zig, C, Rust and Go: Which One for Which Job
>
> 时间：2026 年 12 月 5 日
>
> 作者：Mihalis Tsoukalos
>
> 链接：https://www.mtsoukalos.eu/2026/12/zig-c-rust-and-go-which-one-for-which-job/

---

今年我写了[《Why Zig Over Rust for Systems Programming》](https://www.mtsoukalos.eu/2026/04/why-zig-over-rust-for-systems-programming/)、[《Zig or Go: How I Choose》](https://www.mtsoukalos.eu/2026/10/zig-or-go-how-i-choose/)和[《Why Zig Over C for Systems Programming》](https://www.mtsoukalos.eu/2026/11/why-zig-over-c-for-systems-programming/)。每篇文章都把 Zig 和另一种语言比较，而且大多数时候 Zig 都胜出，这看起来可能会让我像是认为 Zig 是一切问题的答案。我并不这么认为。在这篇文章里，我把这四种语言放在一起，说明什么时候我会选哪一个。

**注（2026 年 12 月 9 日补充）**：这篇文章以及类似文章获得了不少流量，所以我想把一件事说清楚。文章里的一切都是我的个人观点。这些是我自己工作中遵循的**准则**，不是任何人必须遵守的规则或法律。如果你的工作或者团队和我不一样，你的答案也可以不同，这没关系。

## C

当代码需要放进某个已经用 C 写好的东西里时，我会选 C。UNIX 工具的补丁、内核模块，或者现有 C 库里的一个函数，都应该用 C 来写，因为没人愿意为了一个文件就在项目里引入第二门语言和第二个编译器。当硬件替我做出选择时，我也会选 C，比如只有厂商提供的 C 编译器的微控制器。最后一个理由是时间。~~1990 年代的 C 程序今天仍然可以编译~~ C 变化得很慢，1990 年代的 C 程序只需要少量改动或者编译选项就能在今天构建出来，所以如果我知道一个程序二十年内都没人会碰，我可能会用 C 来写它。

## Rust

当内存错误会变成安全问题时，我会选 Rust。Rust 是这四种语言里唯一一个没有垃圾回收器、却仍能在编译期阻止我在释放内存之后继续使用它的语言。C 和 Zig 都做不到这一点，正如我在[《Which Memory Bugs Does Zig Catch?》](https://www.mtsoukalos.eu/2026/11/which-memory-bugs-does-zig-catch/)中展示的那样。对于读取不可信数据的程序，比如文件格式解析器、网络协议实现或者密码学库，这项保证值得付出借用检查器所要求的额外工作。对于我无法逐一确认每个人有多谨慎的大团队，情况也一样。Rust 是我最不喜欢的语言，我日常并不用它。我专门写它的那篇文章给出了原因，但对于这类程序，我不会反对使用它。

## Go

网络服务，以及与数据库、消息队列和 HTTP API 打交道的程序，我会选 Go。Go 标准库几乎包含了这类程序需要的一切，goroutine 也让并发部分很容易写。我在[《Shard Your Locks in Go: Benchmarking Four Cache Designs》](https://www.mtsoukalos.eu/2026/11/shard-your-locks-in-go-benchmarking-four-cache-designs/)中测试过这样一个程序。带有命令和子命令的复杂命令行工具，比如 `docker` 和 `hugo`，我也会选 Go。两者都使用的 `cobra` 包负责处理命令、子命令及其标志，而 `viper` 包负责从文件和环境变量中读取配置。当程序要由别人维护多年时，我也会选它，因为 Go 一直信守「为 Go 1 编写的代码可以继续编译」的承诺。垃圾回收器对这类工作不是问题。当我需要尽快得到一个能用的版本时，Go 仍然是我所知道的最快的途径。

命令行工具必须能在别人的机器上运行。下面的命令在我自己的 Mac 上为 ARM 架构的 Linux 构建了一个静态链接的可执行文件，不需要另外安装任何东西。我缩减了 `file` 的输出：

```bash
$ GOOS=linux GOARCH=arm64 go build -o hello-linux-arm64 hello.go
$ file hello-linux-arm64
hello-linux-arm64: ELF 64-bit LSB executable, ARM aarch64, version 1 (SYSV), statically linked, ...
```

## Zig

小型 UNIX 工具、我想要自己决定每一个内存字节来自哪里的代码，以及我信任其数据的二进制读写程序，我会选 Zig。关于内存那部分，我写在[《Allocators in Zig: Which One and When》](https://www.mtsoukalos.eu/2026/10/allocators-in-zig-which-one-and-when/)里了。当我需要调用 C 库时，我会选它，因为 Zig 直接使用 C ABI，并且能用同一条命令构建 C 代码，我在[《C Strings in Zig》](https://www.mtsoukalos.eu/2026/12/c-strings-in-zig/)里就是这么做的。当我想理解操作系统到底做了什么时，我也会选它，因为 Zig 不会对我隐藏系统调用。Zig 还没到 1.0 版本，而迄今为止每个版本都破坏了我的一些代码，正如[《@cImport() Is gone in Zig 0.17》](https://www.mtsoukalos.eu/2026/10/cimport-removed-in-zig-0.17/)所示，所以我不会把它用在需要多年保持不动的程序上。

## 不止一种语言

这四种语言并不互相排斥。Zig 能编译 C 文件并调用 C 函数，所以 C 项目可以一次一个文件地引入 Zig 代码。Rust 和 Go 也都能调用 C，只是 cgo 会让 Go 程序的构建和交叉编译变得更困难。`zig cc` 命令即使对从不写 Zig 的人也有用，因为它无需额外配置就能交叉编译 C 代码。下面的命令在我的 Mac 上为 Linux 构建了一个 C 程序：

```bash
$ zig cc -target x86_64-linux-musl -o hello-linux-x86_64 hello.c
$ file hello-linux-x86_64
hello-linux-x86_64: ELF 64-bit LSB executable, x86-64, version 1 (SYSV), statically linked, ...
```

## 我如何选择

这些是我会按顺序问自己的问题：

- 代码要放进现有项目吗？**我用项目原本的语言。**
- 目标平台只有 C 编译器吗？我用 C。
- 它要读取来自我不信任的人的数据，而且内存错误会成为安全问题吗？我用 Rust。
- 它是别人要维护多年的网络服务吗？我用 Go。
- 它是带命令和子命令的命令行工具吗？我用 Go。
- 它是小型工具、内存有硬性限制的程序，或者要调用 C 库的代码吗？我用 Zig。
- 我想搞懂某个东西底层是怎么工作的吗？我用 Zig。

## 结语

我最近写的新代码大多用 Zig 或 Go，因为我写的东西大多是工具、服务、编译器、解释器，以及书里的示例。这更多说明的是我的工作，而不是这些语言。如果我的工作是固件，我会写更多 C。如果我的工作是浏览器，我会写 Rust。

---

## 译者注

本文由 AI 辅助翻译，译者进行了后期润色和校对。
