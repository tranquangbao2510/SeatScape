package com.seatscape.stats;

import com.seatscape.stats.SalesStatsRepository.NamedEvent;
import com.seatscape.stats.SalesStatsRepository.SalesStats;
import com.seatscape.stats.SalesStatsRepository.SectionSales;
import com.seatscape.stats.SalesStatsRepository.SessionSales;
import com.seatscape.stats.SalesStatsRepository.When;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.Collections;
import java.util.List;
import java.util.zip.ZipEntry;
import java.util.zip.ZipFile;
import java.util.zip.ZipOutputStream;
import org.dhatim.fastexcel.Workbook;
import org.dhatim.fastexcel.Worksheet;

/**
 * Thống kê bán vé thành file Excel. Tiền, ngày và phần trăm là số thật, để cộng, lọc, vẽ biểu đồ
 * được ngay. Tên sự kiện luôn được ghi là chữ, nên tên bắt đầu bằng dấu "=" không thành công thức.
 */
final class SalesWorkbook {

  /** Khán phòng ở Việt Nam. Excel không có múi giờ, nên giờ trong file là giờ Việt Nam. */
  static final ZoneId VIETNAM = ZoneId.of("Asia/Ho_Chi_Minh");

  private static final String COUNT = "#,##0";
  private static final String MONEY = "#,##0\" ₫\"";
  private static final String PERCENT = "0.0%";
  private static final String DATE = "dd/mm/yyyy";
  private static final String DATE_TIME = "dd/mm/yyyy hh:mm";

  private SalesWorkbook() {}

  /**
   * @param eventId và {@code when} là bộ lọc đã dùng để lấy {@code stats}, ghi lại trong file
   * @param now giờ Việt Nam
   */
  static byte[] write(SalesStats stats, Long eventId, When when, LocalDateTime now)
      throws IOException {
    Path file = Files.createTempFile("seatscape", ".xlsx");
    try {
      // Workbook không tự đóng luồng này, mà file còn mở thì Windows không cho xoá.
      try (var out = Files.newOutputStream(file);
          var workbook = new Workbook(out, "SeatScape", null)) {
        writeOverview(workbook.newWorksheet("Tổng quan"), stats, eventId, when, now);
        writeSessions(workbook.newWorksheet("Từng suất"), stats.sessions());
        writeSections(workbook.newWorksheet("Từng khu"), stats.sections());
        writeDays(workbook.newWorksheet("Theo ngày mua"), stats);
      }
      return repack(file);
    } finally {
      Files.delete(file);
    }
  }

  /**
   * Đóng gói lại bằng bộ nén của Java. fastexcel đóng gói theo kiểu ZIP64 cho file cực lớn, Excel
   * mở được nhưng LibreOffice thì không (<a href="https://github.com/rzymek/opczip/issues/10">lỗi
   * đã biết</a>). {@code ZipInputStream} cũng không đọc được kiểu đó, nên phải qua một file tạm.
   */
  private static byte[] repack(Path file) throws IOException {
    var bytes = new ByteArrayOutputStream();
    try (var from = new ZipFile(file.toFile());
        var to = new ZipOutputStream(bytes)) {
      for (var entry : Collections.list(from.entries())) {
        to.putNextEntry(new ZipEntry(entry.getName()));
        from.getInputStream(entry).transferTo(to);
        to.closeEntry();
      }
    }
    return bytes.toByteArray();
  }

  private static void writeOverview(
      Worksheet sheet, SalesStats stats, Long eventId, When when, LocalDateTime now) {
    int seats = stats.sessions().stream().mapToInt(SessionSales::seats).sum();
    int sold = stats.sessions().stream().mapToInt(SessionSales::sold).sum();
    long revenue = stats.sessions().stream().mapToLong(SessionSales::revenue).sum();
    String event =
        stats.events().stream()
            .filter(it -> eventId != null && it.id() == eventId)
            .map(NamedEvent::title)
            .findFirst()
            .orElse("Tất cả");
    String sessions =
        switch (when) {
          case null -> "Tất cả";
          case UPCOMING -> "Sắp diễn";
          case PAST -> "Đã diễn";
        };

    sheet.width(0, 24);
    sheet.width(1, 36);
    sheet.value(0, 0, "Thống kê bán vé SeatScape");
    sheet.style(0, 0).bold().fontSize(14).set();
    String[] names = {
      "Số liệu lúc",
      "Sự kiện",
      "Suất diễn",
      "Số suất",
      "Doanh thu",
      "Vé đã bán",
      "Số ghế",
      "Lấp đầy",
      "Vé đã huỷ",
      "Tiền đã hoàn"
    };
    for (int i = 0; i < names.length; i++) sheet.value(2 + i, 0, names[i]);
    sheet.value(2, 1, now);
    sheet.value(3, 1, event);
    sheet.value(4, 1, sessions);
    sheet.value(5, 1, stats.sessions().size());
    sheet.value(6, 1, revenue);
    sheet.value(7, 1, sold);
    sheet.value(8, 1, seats);
    sheet.value(9, 1, fill(sold, seats));
    sheet.value(10, 1, stats.refunds().tickets());
    sheet.value(11, 1, stats.refunds().amount());
    sheet.range(2, 1, 11, 1).style().horizontalAlignment("left").set();
    sheet.style(2, 1).format(DATE_TIME).set();
    sheet.style(6, 1).format(MONEY).bold().set();
    sheet.range(7, 1, 8, 1).style().format(COUNT).set();
    sheet.style(9, 1).format(PERCENT).set();
    sheet.style(10, 1).format(COUNT).set();
    sheet.style(11, 1).format(MONEY).set();
    sheet.value(
        13,
        0,
        "Doanh thu và vé đã bán không tính vé đã huỷ và suất đã huỷ. Tiền đã hoàn là mô phỏng.");
    sheet.value(14, 0, "Giờ trong file là giờ Việt Nam.");
  }

  private static void writeSessions(Worksheet sheet, List<SessionSales> sessions) {
    writeHeader(
        sheet,
        new String[] {
          "Sự kiện", "Phòng", "Giờ diễn", "Số ghế", "Vé đã bán", "Lấp đầy", "Doanh thu"
        },
        new int[] {32, 28, 18, 10, 11, 10, 18});
    int row = 0;
    for (SessionSales session : sessions) {
      row++;
      sheet.value(row, 0, session.title());
      sheet.value(row, 1, session.venueName());
      sheet.value(row, 2, LocalDateTime.ofInstant(session.startsAt(), VIETNAM));
      sheet.style(row, 2).format(DATE_TIME).set();
      writeSales(sheet, row, 3, session.seats(), session.sold(), session.revenue());
    }
  }

  private static void writeSections(Worksheet sheet, List<SectionSales> sections) {
    writeHeader(
        sheet,
        new String[] {"Phòng", "Khu", "Số ghế mọi suất", "Vé đã bán", "Lấp đầy", "Doanh thu"},
        new int[] {28, 20, 17, 11, 10, 18});
    int row = 0;
    for (SectionSales section : sections) {
      row++;
      // Phòng chỉ có một khu thì khu đó không có tên.
      boolean isWhole =
          sections.stream().filter(it -> it.venueName().equals(section.venueName())).count() == 1;
      sheet.value(row, 0, section.venueName());
      sheet.value(row, 1, isWhole ? "Cả phòng" : section.section());
      writeSales(sheet, row, 2, section.seats(), section.sold(), section.revenue());
    }
  }

  private static void writeDays(Worksheet sheet, SalesStats stats) {
    writeHeader(sheet, new String[] {"Ngày mua", "Vé đã bán", "Doanh thu"}, new int[] {14, 11, 18});
    int row = 0;
    for (var day : stats.days()) {
      row++;
      sheet.value(row, 0, day.date());
      sheet.style(row, 0).format(DATE).set();
      sheet.value(row, 1, day.sold());
      sheet.style(row, 1).format(COUNT).set();
      sheet.value(row, 2, day.revenue());
      sheet.style(row, 2).format(MONEY).set();
    }
  }

  /** Dòng tên cột, đứng yên khi cuộn. */
  private static void writeHeader(Worksheet sheet, String[] names, int[] widths) {
    for (int i = 0; i < names.length; i++) {
      sheet.value(0, i, names[i]);
      sheet.width(i, widths[i]);
    }
    sheet.range(0, 0, 0, names.length - 1).style().bold().fillColor("E6E6E6").set();
    sheet.freezePane(0, 1);
  }

  /** Bốn cột: số ghế, vé đã bán, lấp đầy, doanh thu. */
  private static void writeSales(
      Worksheet sheet, int row, int column, int seats, int sold, long revenue) {
    sheet.value(row, column, seats);
    sheet.value(row, column + 1, sold);
    sheet.range(row, column, row, column + 1).style().format(COUNT).set();
    sheet.value(row, column + 2, fill(sold, seats));
    sheet.style(row, column + 2).format(PERCENT).set();
    sheet.value(row, column + 3, revenue);
    sheet.style(row, column + 3).format(MONEY).set();
  }

  private static double fill(int sold, int seats) {
    return seats == 0 ? 0 : (double) sold / seats;
  }
}
