export interface ChangelogVersion {
  version: string;
  date: string;
  notes: string[];
}

export const LATEST_VERSION_NAME = "Ver 3.8";

export const changelogHistory: ChangelogVersion[] = [
   {version: "Version 3.8",
    date: "27/8",
    notes: [
      "thêm chức năng Dòng Chảy Vận Mệnh khiến cho thế giới này tự vận hành không phụ thuộc vào nhân vật chính nữa",
      "thêm chức năng Tái Cấu Trúc để viết lại 1 NPC hoặc nhân vật chính theo ý muốn"
    ]},
   {version: "Version 3.6",
    date: "26/8",
    notes: [
      "tập trung các chức năng lại thành trung tâm điều khiển AI và chức năng xử lý rút gọn hoặc tẩy trắng pc và npc",
      "thêm chức năng viết lại cốt truyện gần nhất",
      "thêm biên niên sử ghi lại thông tin mỗi lượt"
    ]},
  {version: "Version 3.5",
    date: "22/8",
    notes: [
      "Thêm Ngôi kể nhãn quan toàn tri góc kể rộng và xuất hiện các sự kiện song song với cốt truyện mà chỉ có người chơi biết không ảnh hưởng đến npc hay pc",
      "Thêm hướng dẫn trong cài đặt game ai bị gì vào đó xem",
      "fix lỗi TagName bị lẫn vào trong thuộc tính và lựa chọn"
    ]},
  {
    version: "Version 3.4",
    date: "22/8",
    notes: [
      "Chỉnh sửa lại cách tâm trí Tâm Trí NPC hoạt động",
      "Thêm tự động lưu trạng thái ở mỗi lần chơi: Dục Vọng, Tâm Trí NPC, Lương Tâm...",
      "Thêm nút 'Hướng dẫn' nổi bật tại menu chính để truy cập tài liệu hướng dẫn.",
      "Thiết kế lại giao diện hiển thị 'Thông Tin Cập Nhật' rõ ràng, trực quan hơn."
    ]
  },
  {
    version: "Version 3.3",
    date: "21/8",
    notes: [
      "Tạo khu vực chứa tri thức của nhân vật về thế giới.",
      "Fix tri thức tạo vô tội vạ mà không cập nhật."
    ]
  },
  {
    version: "Version 3.2",
    date: "21/8",
    notes: [
      "Fix lỗi xoay key.",
      "Fix quên trạng thái."
    ]
  },
  {
    version: "Version 3.1",
    date: "20/8",
    notes: [
      "Cập nhật lại cách trạng thái hoạt động tái sử dụng và hạn chế tạo thêm các trạng thái thừa, tự xóa các trạng thái vĩnh viễn nếu thực hiện đúng điều kiện yêu cầu.",
      "Dời vị trí của sáng tạo năng lực vào trong sổ tay kỹ năng.",
      "Thêm tính năng sửa/xóa thuộc tính.",
      "Thêm chức năng tạo thuộc tính và năng lực cho người dùng.",
      "Các thuộc tính ảnh hưởng liền khi vừa được tạo.",
      "Thông tin thuộc tính nào không thích thì bỏ trống."
    ]
  },
  {
    version: "Version 3.0",
    date: "19/8",
    notes: [
      "Fix NPC bị rỗng tính cách.",
      "Fix các trạng thái không ổn định, có ảnh hưởng hơn."
    ]
  },
  {
    version: "Version 2.9",
    date: "18/8",
    notes: [
      "Thay đổi về cơ chế trạng thái của game.",
      "Hiệu chỉnh lại prompts.",
      "Fix xoay tua key API.",
      "Fix quên cập nhật NPC."
    ]
  }
];
