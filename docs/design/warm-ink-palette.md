# 介面配色改為「暖墨」（2026-12-22）

醫師選定。取代 `warm-tokens-plan.md` §1 的「暖墨＋金」主色與中性色；該文件的語意規則、列印與主題機制仍適用。

- 理由：原本的金色主色和 `--warning` 幾乎分不出來（OKLab 色差淺色 5、深色 4）；暖墨為 24、10。
- 不變：圖示、`--accent`、success／warning／danger、圖表分類色 `--chart-1..3`。
- 提案：agy（暖墨、暮梅）、Claude（橄欖）。審查：Claude subagent。grok 未參與。
- 未採用：暮梅（接近眠序紫與主品牌胭脂）、橄欖（接近 success 綠）。
- 審查後微調：淺色 surface-2、primary-container；深色 primary、primary-hover、primary-container（選中分頁更明顯、深色按鈕不刺眼）。
- 對比：所有文字配對至少 4.5:1，`--border-strong` 對底色與表面至少 3:1。

| token | 淺色 | 深色 |
|---|---|---|
| --bg | #FAF7F0 | #14110E |
| --surface | #FFFFFF | #1E1A15 |
| --surface-2 | #F5F1E8 | #29231D |
| --primary | #2F2721 | #CFC3B2 |
| --on-primary | #FAF7F0 | #1E1914 |
| --primary-hover | #1F1914 | #DDD2C3 |
| --primary-container | #E0D6C4 | #403529 |
| --on-primary-container | #261F19 | #EDE6DA |
| --text | #231C15 | #ECE5DA |
| --text-2 | #554C42 | #B8AEA0 |
| --text-3 | #675C50 | #9E9384 |
| --border | #E3DCCD | #362F27 |
| --border-strong | #7D7264 | #807566 |
