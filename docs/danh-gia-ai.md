# AI hiểu câu tiếng Việt tới đâu

Model `gemini-3.5-flash-lite`, đo ngày 2026-12-23, 60 câu. File này do `WishParserEvaluation` ghi ra, đừng sửa tay. Dữ liệu thô: [danh-gia-ai.json](danh-gia-ai.json).

| Trường | Tất cả | Câu do ChatGPT viết | Câu do Gemini viết |
|---|---|---|---|
| Số người | 60/60 (100%) | 30/30 (100%) | 30/30 (100%) |
| Ngân sách | 59/60 (98%) | 30/30 (100%) | 29/30 (97%) |
| Cho cả nhóm hay mỗi vé | 60/60 (100%) | 30/30 (100%) | 30/30 (100%) |
| Ngồi liền nhau | 60/60 (100%) | 30/30 (100%) | 30/30 (100%) |
| Khoảng cách | 60/60 (100%) | 30/30 (100%) | 30/30 (100%) |
| Ưu tiên | 60/60 (100%) | 30/30 (100%) | 30/30 (100%) |
| **Đúng hết cả câu** | 59/60 (98%) | 30/30 (100%) | 29/30 (97%) |

Lần gọi đầu bị lỗi hoặc quá chậm: 7 câu. App không gọi lại mà bảo người dùng điền bộ lọc, còn ở đây thì gọi tối đa 3 lần để đo được khả năng hiểu. Gọi mãi không được: 0 câu. Thời gian trả lời: một nửa số câu dưới 828 ms, chậm nhất 7976 ms.

## Các câu hiểu sai

| Câu | Trường | Đúng ra là | AI hiểu là |
|---|---|---|---|
| Tầm 400 cành có ghế nào ngồi ngay trục giữa không bị lệch sang hai cánh không bạn? | Ngân sách | 400000 | 400000000 |
