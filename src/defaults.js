/* Dữ liệu mẫu ban đầu – chỉ dùng khi thiết bị chưa có dữ liệu. */
const DEFAULT_INVENTORY = [
  { id: "NL-01", name: "Hồng Ecuador", color: "Đỏ tươi", supplier: "Nhập khẩu Ecuador", cat: "Hoa chính", bulkUnit: "bó", retailUnit: "cành", ratio: 20, retailCost: 18000, totalRetailIn: 100, totalRetailOut: 20, inDate: "2026-09-15" },
  { id: "NL-02", name: "Cát tường", color: "Trắng viền tím", supplier: "Nhà Thái Trang", cat: "Hoa cành", bulkUnit: "bó", retailUnit: "cành", ratio: 10, retailCost: 12000, totalRetailIn: 60, totalRetailOut: 10, inDate: "2026-09-15" },
  { id: "NL-03", name: "Lá bạc", color: "Xanh phấn", supplier: "Vườn Đà Lạt", cat: "Lá phụ", bulkUnit: "bó", retailUnit: "cành", ratio: 20, retailCost: 5000, totalRetailIn: 80, totalRetailOut: 10, inDate: "2026-09-14" },
  { id: "NL-04", name: "Xốp Hàn", color: "Hồng", supplier: "Hà Mi", cat: "Bao gói", bulkUnit: "xấp", retailUnit: "tờ", ratio: 20, retailCost: 2750, totalRetailIn: 200, totalRetailOut: 8, inDate: "2026-09-17" },
  { id: "NL-05", name: "Ruy băng voan 2.5cm", color: "Trắng sữa", supplier: "Xưởng phụ liệu", cat: "Bao gói", bulkUnit: "cuộn", retailUnit: "mét", ratio: 50, retailCost: 2000, totalRetailIn: 100, totalRetailOut: 4, inDate: "2026-09-10" },
  { id: "NL-06", name: "Xốp Oasis Maxlife", color: "Xanh lá", supplier: "Nhà Thái Trang", cat: "Vật tư", bulkUnit: "thùng", retailUnit: "cục xốp", ratio: 20, retailCost: 15000, totalRetailIn: 40, totalRetailOut: 2.33, inDate: "2026-09-01" }
];

const DEFAULT_RECIPE_LINES = [
  { matId: "NL-01", group: "Hoa", name: "Hồng Ecuador", color: "Đỏ tươi", unit: "cành", qty: 10, cost: 18000, lossPct: 15 },
  { matId: "NL-03", group: "Lá", name: "Lá bạc", color: "Xanh phấn", unit: "cành", qty: 5, cost: 5000, lossPct: 5 },
  { matId: "NL-04", group: "Giấy", name: "Xốp Hàn", color: "Hồng", unit: "tờ", qty: 4, cost: 2750, lossPct: 0 },
  { matId: "NL-05", group: "Phụ liệu", name: "Ruy băng voan 2.5cm", color: "Trắng sữa", unit: "mét", qty: 2, cost: 2000, lossPct: 0 }
];

const DEFAULT_PRODUCTS = [
  {
    id: "SP-001",
    name: "Bó Hoa Hồng Đỏ & Xốp Hàn Hồng",
    size: "Size M",
    cogs: 285000,
    suggestedPrice: 450000,
    items: [
      { matId: "NL-01", name: "Hồng Ecuador (Đỏ tươi)", qty: 10, unit: "cành" },
      { matId: "NL-03", name: "Lá bạc (Xanh phấn)", qty: 5, unit: "cành" },
      { matId: "NL-04", name: "Xốp Hàn (Hồng)", qty: 4, unit: "tờ" },
      { matId: "NL-05", name: "Ruy băng voan 2.5cm (Trắng sữa)", qty: 2, unit: "mét" }
    ],
    note: "Bó mẫu chuẩn Kim Flora"
  }
];

const DEFAULT_ORDERS = [
  {
    code: "KF-170926-01",
    date: "2026-09-17",
    productId: "SP-001",
    item: "Bó Hoa Hồng Đỏ & Xốp Hàn Hồng (Size M)",
    channel: "Shopee",
    platformPct: 30,
    customer: "Chị Lan (0912345678)",
    receiver: "Mẹ Chị Lan - Q1, TP.HCM",
    price: 550000,
    shipFee: 0,
    deposit: 550000,
    cost: 285000,
    status: "Hoàn tất",
    note: "Đơn sàn Shopee - trừ 30% phí"
  },
  {
    code: "KF-170926-02",
    date: "2026-09-17",
    productId: "SP-001",
    item: "Bó Hoa Hồng Đỏ & Xốp Hàn Hồng (Size M)",
    channel: "Zalo / Hotline",
    platformPct: 0,
    customer: "Anh Tuấn (0987654321)",
    receiver: "Bạn gái - Bình Thạnh",
    price: 450000,
    shipFee: 30000,
    deposit: 200000,
    cost: 285000,
    status: "Đang giao",
    note: "Đơn Zalo trực tiếp - Phí 0%"
  }
];

const DEFAULT_CASHFLOW = [
  { type: "THU", desc: "Thu Shopee đơn KF-170926-01 (sau trừ phí)", amount: 385000 },
  { type: "THU", desc: "Thu cọc đơn KF-170926-02 (Anh Tuấn)", amount: 200000 },
  { type: "CHI", desc: "Tiền mặt bằng tháng 9", amount: 2000000 },
  { type: "CHI", desc: "Tiền điện 350kw x 3.000đ", amount: 1050000 }
];

const DEFAULT_PLANS = [
  {
    "id": "PLAN-2026W39-01",
    "type": "week",
    "date": "2026-09-22",
    "title": "KF-BH-01 – Bó tròn pastel gọn",
    "category": "Sản xuất mẫu web",
    "priority": "Cao",
    "status": "Chưa làm",
    "details": "Size mẫu chụp: M – Ø40–45 cm\nTone màu: Hồng phấn – kem – xanh non\nHoa/nguyên liệu phải dùng: Hồng kem/hồng phấn, cát tường trắng, tú cầu kem, cúc tana, lá bạc\nHoa/nguyên liệu thay thế: Hồng → cẩm chướng; cát tường → mao lương; tú cầu → cúc mẫu đơn; tana → baby"
  },
  {
    "id": "PLAN-2026W39-02",
    "type": "week",
    "date": "2026-09-22",
    "title": "KF-GH-01 – Giỏ sinh nhật garden (tự nhiên như vườn)",
    "category": "Sản xuất mẫu web",
    "priority": "Cao",
    "status": "Chưa làm",
    "details": "Size mẫu chụp: M – 40 × 40 cm\nTone màu: Hồng phấn – kem – trắng\nHoa/nguyên liệu phải dùng: Hồng phấn, cát tường, tú cầu, cẩm chướng, tana, lá\nHoa/nguyên liệu thay thế: Hồng → mao lương; tú cầu → cúc mẫu đơn; tana → baby"
  },
  {
    "id": "PLAN-2026W39-03",
    "type": "week",
    "date": "2026-09-22",
    "title": "KF-HH-01 – Hộp tròn thấp pastel",
    "category": "Sản xuất mẫu web",
    "priority": "Cao",
    "status": "Chưa làm",
    "details": "Size mẫu chụp: M – Ø25–28 cm\nTone màu: Hồng phấn – kem – trắng\nHoa/nguyên liệu phải dùng: Hồng phấn, cát tường trắng, cẩm chướng kem, tú cầu hồng\nHoa/nguyên liệu thay thế: Hồng → mao lương; cát tường → hồng trắng; tú cầu → cúc mẫu đơn"
  },
  {
    "id": "PLAN-2026W39-04",
    "type": "week",
    "date": "2026-09-22",
    "title": "KF-BT-02 – Túi hoa pastel",
    "category": "Sản xuất mẫu web",
    "priority": "Cao",
    "status": "Chưa làm",
    "details": "Size mẫu chụp: M – túi 25–30 cm\nTone màu: Hồng nude – kem – lilac\nHoa/nguyên liệu phải dùng: Hồng nude, cát tường lilac, cẩm chướng kem, tana\nHoa/nguyên liệu thay thế: Hồng → đồng tiền nude; cát tường → hồng tím; tana → baby"
  },
  {
    "id": "PLAN-2026W39-05",
    "type": "week",
    "date": "2026-09-23",
    "title": "KF-BH-02 – Bó tròn trắng xanh",
    "category": "Sản xuất mẫu web",
    "priority": "Cao",
    "status": "Chưa làm",
    "details": "Size mẫu chụp: M – Ø40–45 cm\nTone màu: Trắng kem – xanh sage (xanh xô thơm)\nHoa/nguyên liệu phải dùng: Hồng trắng, cát tường trắng, cẩm chướng xanh nhạt, tú cầu trắng/xanh, eucalyptus\nHoa/nguyên liệu thay thế: Hồng → cúc mẫu đơn; cát tường → cẩm chướng chùm; tú cầu → cúc ping pong; eucalyptus → lá bạc"
  },
  {
    "id": "PLAN-2026W39-06",
    "type": "week",
    "date": "2026-09-23",
    "title": "KF-GH-02 – Giỏ trắng xanh thanh lịch",
    "category": "Sản xuất mẫu web",
    "priority": "Cao",
    "status": "Chưa làm",
    "details": "Size mẫu chụp: M – 40 × 45 cm\nTone màu: Trắng – kem – xanh non\nHoa/nguyên liệu phải dùng: Hồng trắng, tú cầu xanh, cát tường trắng, cúc ping pong xanh, eucalyptus\nHoa/nguyên liệu thay thế: Hồng → cẩm chướng; tú cầu → cúc mẫu đơn; ping pong → cẩm chướng chùm"
  },
  {
    "id": "PLAN-2026W39-07",
    "type": "week",
    "date": "2026-09-23",
    "title": "KF-BT-01 – Bình hoa để bàn bất đối xứng",
    "category": "Sản xuất mẫu web",
    "priority": "Cao",
    "status": "Chưa làm",
    "details": "Size mẫu chụp: M – cao 50–60 cm\nTone màu: Trắng kem – xanh sage\nHoa/nguyên liệu phải dùng: Hồng trắng, calla/lan trắng, cát tường, tú cầu, eucalyptus\nHoa/nguyên liệu thay thế: Calla → lan; hồng → cẩm chướng; tú cầu → cúc mẫu đơn"
  },
  {
    "id": "PLAN-2026W39-08",
    "type": "week",
    "date": "2026-09-23",
    "title": "KF-CD-01 – Bó cưới organic (tự nhiên)",
    "category": "Sản xuất mẫu web",
    "priority": "Cao",
    "status": "Chưa làm",
    "details": "Size mẫu chụp: Ø28–32 cm\nTone màu: Trắng kem – xanh non\nHoa/nguyên liệu phải dùng: Calla trắng, tulip trắng, cát tường trắng, lan trắng, eucalyptus\nHoa/nguyên liệu thay thế: Calla → hồng trắng; tulip → mao lương; lan → cát tường"
  },
  {
    "id": "PLAN-2026W39-09",
    "type": "week",
    "date": "2026-09-24",
    "title": "KF-BH-03 – Bó 1 mặt mềm",
    "category": "Sản xuất mẫu web",
    "priority": "Cao",
    "status": "Chưa làm",
    "details": "Size mẫu chụp: M – ngang 40–45 cm\nTone màu: Lilac – xanh baby – trắng\nHoa/nguyên liệu phải dùng: Cát tường tím nhạt, delphinium xanh nhạt, hồng trắng, cúc tana trắng, lá xám\nHoa/nguyên liệu thay thế: Cát tường → hồng tím; delphinium → mõm sói; tana → baby; hồng trắng → cẩm chướng trắng"
  },
  {
    "id": "PLAN-2026W39-10",
    "type": "week",
    "date": "2026-09-24",
    "title": "KF-HH-02 – Hộp lilac hiện đại",
    "category": "Sản xuất mẫu web",
    "priority": "Cao",
    "status": "Chưa làm",
    "details": "Size mẫu chụp: M – Ø25–28 cm\nTone màu: Lilac – trắng – xanh baby\nHoa/nguyên liệu phải dùng: Hồng/cát tường lilac, hồng trắng, delphinium xanh nhạt, cúc tana\nHoa/nguyên liệu thay thế: Hồng lilac → cẩm chướng tím nhạt; delphinium → mõm sói; tana → baby"
  },
  {
    "id": "PLAN-2026W39-11",
    "type": "week",
    "date": "2026-09-24",
    "title": "KF-HM-01 – Bó hoa vải/sáp pastel",
    "category": "Sản xuất mẫu web",
    "priority": "Cao",
    "status": "Chưa làm",
    "details": "Size mẫu chụp: M – Ø35–40 cm\nTone màu: Hồng phấn – lilac – kem – xanh baby\nHoa/nguyên liệu phải dùng: Hoa vải/sáp hiện có + hoa phụ/lá vải\nHoa/nguyên liệu thay thế: Đổi các đầu hoa cùng vai trò và cùng độ sáng màu"
  },
  {
    "id": "PLAN-2026W39-12",
    "type": "week",
    "date": "2026-09-25",
    "title": "KF-BH-04 – Bó 1 mặt tươi sáng",
    "category": "Sản xuất mẫu web",
    "priority": "Cao",
    "status": "Chưa làm",
    "details": "Size mẫu chụp: M – 40–45 cm\nTone màu: Vàng bơ – cam đào – kem\nHoa/nguyên liệu phải dùng: Hồng vàng kem, đồng tiền đào, cẩm chướng kem, cát tường trắng, thanh liễu\nHoa/nguyên liệu thay thế: Hồng → cúc mẫu đơn vàng; đồng tiền → hồng cam; cẩm chướng → cát tường; thanh liễu → baby"
  },
  {
    "id": "PLAN-2026W39-13",
    "type": "week",
    "date": "2026-09-25",
    "title": "KF-GH-03 – Giỏ chúc mừng tươi sáng",
    "category": "Sản xuất mẫu web",
    "priority": "Cao",
    "status": "Chưa làm",
    "details": "Size mẫu chụp: M/L – 45 × 50 cm\nTone màu: Vàng kem – cam đào – xanh\nHoa/nguyên liệu phải dùng: Hồng vàng, đồng tiền đào, cẩm chướng cam nhạt, mõm sói trắng, lá xanh\nHoa/nguyên liệu thay thế: Hồng → cúc vàng; đồng tiền → hồng cam; mõm sói → delphinium"
  },
  {
    "id": "PLAN-2026W39-14",
    "type": "week",
    "date": "2026-09-25",
    "title": "KF-KT-01 – Kệ khai trương 1 tầng",
    "category": "Sản xuất mẫu web",
    "priority": "Cao",
    "status": "Chưa làm",
    "details": "Size mẫu chụp: M – cao khoảng 1,4–1,5 m\nTone màu: Cam đào – vàng kem – xanh\nHoa/nguyên liệu phải dùng: Hồng cam đào, đồng tiền, cúc mẫu đơn vàng, mõm sói/delphinium, lá\nHoa/nguyên liệu thay thế: Hồng → cẩm chướng cam; cúc mẫu đơn → tú cầu; mõm sói → lay ơn"
  },
  {
    "id": "PLAN-2026W39-15",
    "type": "week",
    "date": "2026-09-26",
    "title": "KF-BH-05 – Bó nghệ thuật bất đối xứng",
    "category": "Sản xuất mẫu web",
    "priority": "Cao",
    "status": "Chưa làm",
    "details": "Size mẫu chụp: M/L – 45–50 cm\nTone màu: Đỏ berry – hồng tro – kem\nHoa/nguyên liệu phải dùng: Hồng đỏ berry, hồng nude/hồng đất, cát tường kem, lan/calla trắng, eucalyptus\nHoa/nguyên liệu thay thế: Hồng berry → cẩm chướng đỏ rượu; hồng nude → đồng tiền nude; calla → lan; eucalyptus → lá bạc"
  },
  {
    "id": "PLAN-2026W39-16",
    "type": "week",
    "date": "2026-09-26",
    "title": "KF-KT-02 – Trụ chúc mừng bất đối xứng",
    "category": "Sản xuất mẫu web",
    "priority": "Cao",
    "status": "Chưa làm",
    "details": "Size mẫu chụp: M – cao khoảng 1,2–1,4 m\nTone màu: Berry – hồng tro – kem\nHoa/nguyên liệu phải dùng: Hồng berry, cẩm chướng đỏ rượu, cát tường kem, tú cầu trắng, lá xám\nHoa/nguyên liệu thay thế: Hồng → cúc đỏ rượu; cát tường → hồng kem; tú cầu → cúc mẫu đơn"
  },
  {
    "id": "PLAN-2026W39-17",
    "type": "week",
    "date": "2026-09-26",
    "title": "KF-CD-02 – Tráp dạm ngõ hoa + quả",
    "category": "Sản xuất mẫu web",
    "priority": "Cao",
    "status": "Chưa làm",
    "details": "Size mẫu chụp: Ø40–45 cm\nTone màu: Đỏ berry – kem – xanh\nHoa/nguyên liệu phải dùng: Hồng đỏ, cẩm chướng đỏ, hoa trắng/kem, lá + trái cây\nHoa/nguyên liệu thay thế: Hồng → cúc đỏ; cẩm chướng → hồng đỏ khác giống; hoa kem → cát tường"
  },
  {
    "id": "PLAN-2026W39-18",
    "type": "week",
    "date": "2026-09-26",
    "title": "KF-QT-01 – Bó dâu tây",
    "category": "Sản xuất mẫu web",
    "priority": "Cao",
    "status": "Chưa làm",
    "details": "Size mẫu chụp: M – Ø35–40 cm\nTone màu: Đỏ dâu – kem – xanh lá\nHoa/nguyên liệu phải dùng: Dâu tây + tana trắng hoặc baby rất ít + lá\nHoa/nguyên liệu thay thế: Dâu → nho đỏ; tana → baby; lá → rosemary"
  },
  {
    "id": "PLAN-2026W39-19",
    "type": "week",
    "date": "2026-09-27",
    "title": "KF-QT-02 – Bó trái cây mix",
    "category": "Sản xuất mẫu web",
    "priority": "Cao",
    "status": "Chưa làm",
    "details": "Size mẫu chụp: M – Ø40–45 cm\nTone màu: Đỏ mận – xanh ổi – kem\nHoa/nguyên liệu phải dùng: Ổi, mận, nhãn/nho + hoa trắng nhỏ rất ít\nHoa/nguyên liệu thay thế: Mận → táo đỏ; ổi → lê xanh; nhãn → nho xanh"
  },
  {
    "id": "PLAN-2026W39-20",
    "type": "week",
    "date": "2026-09-27",
    "title": "KF-QT-03 – Bó salad",
    "category": "Sản xuất mẫu web",
    "priority": "Cao",
    "status": "Chưa làm",
    "details": "Size mẫu chụp: M/L – Ø40–45 cm\nTone màu: Xanh rau – cam cà rốt – nâu đỏ – kem\nHoa/nguyên liệu phải dùng: Xà lách, dưa leo, cà rốt, cà chua bi nâu, mayonnaise nhỏ\nHoa/nguyên liệu thay thế: Xà lách → kale; dưa leo → ớt chuông xanh; cà chua nâu → cà chua bi đỏ"
  },
  {
    "id": "PLAN-2026W39-21",
    "type": "week",
    "date": "2026-09-24",
    "title": "Chỉnh ảnh 11 mẫu đầu",
    "category": "Chụp ảnh / nội dung",
    "priority": "Vừa",
    "status": "Chưa làm",
    "details": "Dùng thời gian còn lại trong ngày để chỉnh ảnh 11 mẫu đầu. Giữ ảnh sáng, rõ sản phẩm và thống nhất cách trình bày trên web."
  },
  {
    "id": "PLAN-2026W39-22",
    "type": "week",
    "date": "2026-09-27",
    "title": "Hoàn thiện dữ liệu 20 mẫu trên web",
    "category": "Quản trị",
    "priority": "Cao",
    "status": "Chưa làm",
    "details": "Chụp bổ sung → đo kích thước thật → tính giá → chọn ảnh đại diện → nhập tên/mã/size/mô tả lên web → kiểm tra lại danh mục."
  },
  {
    "id": "PLAN-2026W39-23",
    "type": "week",
    "date": "2026-09-27",
    "title": "Mục tiêu tuần: đủ 20 mã mẫu lõi thật",
    "category": "Quản trị",
    "priority": "Cao",
    "status": "Đang làm",
    "details": "Mục tiêu cuối tuần: 20 mã mẫu có thật → đủ 8 danh mục → có công thức hoa → có hoa thay thế → có kích thước → có tone → có ảnh thật. Mẫu chính ưu tiên size M. Mua hoa theo 5 mẻ màu: Hồng pastel/kem → Trắng/xanh → Lilac/xanh baby → Vàng/cam đào → Berry/đỏ."
  }
];

const DEFAULTS = {
  inventory: DEFAULT_INVENTORY, recipeLines: DEFAULT_RECIPE_LINES, products: DEFAULT_PRODUCTS,
  orders: DEFAULT_ORDERS, cashFlow: DEFAULT_CASHFLOW, plans: DEFAULT_PLANS,
};
