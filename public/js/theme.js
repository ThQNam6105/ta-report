// Chọn màu sáng hay tối trước khi trang vẽ ra, nên tệp này nạp ngay ở <head> chứ không phải module.
(() => {
  const system = matchMedia('(prefers-color-scheme: dark)');

  globalThis.applyTheme = () => {
    let choice;
    try {
      choice = JSON.parse(localStorage.getItem('ta-report-settings'))?.theme; // cùng khóa với settings.js
    } catch {
      // Chưa có cài đặt hoặc cài đặt hỏng thì theo máy.
    }
    const dark = choice === 'dark' || (choice !== 'light' && system.matches);
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    // Thanh trạng thái của điện thoại trùng màu --board trong app.css.
    document.querySelector('meta[name="theme-color"]').content = dark ? '#14233f' : '#f26200';
  };

  applyTheme();
  system.addEventListener('change', applyTheme);
})();
