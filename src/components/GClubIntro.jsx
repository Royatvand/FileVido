import './GClubIntro.css'

function GClubIntro() {
  return (
    <section className="gf-intro" id="gf-club-intro" lang="fa" dir="rtl" aria-labelledby="gf-intro-h">
      <div className="gf-intro-bg" aria-hidden="true"><i /><i /><i /></div>
      <div className="gf-intro-grid">
        <div className="gf-intro-copy">
          <div className="gf-intro-brand">
            <svg className="gf-intro-mark" viewBox="0 0 64 64" aria-hidden="true">
              <defs><linearGradient id="gf-introG" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#a78bfa"/><stop offset=".55" stopColor="#3b82f6"/><stop offset="1" stopColor="#22d3ee"/></linearGradient></defs>
              <circle cx="32" cy="32" r="23" fill="none" stroke="url(#gf-introG)" strokeWidth="6" strokeDasharray="118.4 200" strokeLinecap="round"/>
              <path d="M32 32 H55" stroke="url(#gf-introG)" strokeWidth="6"/><circle cx="32" cy="32" r="8" fill="#ffb800"/>
            </svg>
            <span><b>G CLUB</b><small>حلقه معامله‌گران</small></span><em className="gf-intro-free">رایگان</em>
          </div>
          <h2 id="gf-intro-h">سیگنال‌های آماده و رایگان<br/><span>بر پایهٔ الگوریتم‌های معاملاتی قدیمی فایننس</span></h2>
          <p className="gf-intro-lead">
            الگوریتم‌های قدیمی فایننس طبق قواعد مشخص معامله می‌کنند. به‌محض باز شدن هر معامله، جی کلاب سیگنال آن را با نقطهٔ ورود، حد ضرر و هدف قیمتی منتشر می‌کند. می‌تونی سیگنال‌ها رو خودت بررسی و اجرا کنی یا اجرای خودکار رو در متاتریدر ۵ فعال کنی.
            <br/><br/><strong>شرط عضویت</strong> — با لینک ما در کارگزاری همکار حساب باز کن و حداقل ۱۰۰ دلار به حساب خودت واریز کن. پول در حساب خودت می‌ماند و ما از کارگزاری کمیسیون می‌گیریم.
          </p>
          <ul className="gf-intro-feats">
            <li><svg viewBox="0 0 24 24"><path d="M3 17l5-5 4 4 8-9"/><path d="M15 7h5v5"/></svg><div><b>سیگنال آماده و لحظه‌ای</b><small>نقطهٔ ورود، حد ضرر و هدف قیمتی در هر سیگنال</small></div></li>
            <li><svg viewBox="0 0 24 24"><rect x="4" y="8" width="16" height="12" rx="3"/><path d="M12 4v4M9 13h.01M15 13h.01M9 17h6"/></svg><div><b>الگوریتم‌های معاملاتی</b><small>معامله بر اساس قواعد مشخص ورود، خروج و مدیریت ریسک</small></div></li>
            <li><svg viewBox="0 0 24 24"><rect x="8" y="8" width="12" height="12" rx="2.5"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/></svg><div><b>اجرای خودکار اختیاری</b><small>امکان اجرای سیگنال روی متاتریدر ۵ با تنظیم ریسک و سقف حجم معامله</small></div></li>
            <li><svg viewBox="0 0 24 24"><path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/></svg><div><b>کارنامه عمومی</b><small>همه معامله‌ها، ضررها هم، بدون حذف</small></div></li>
          </ul>
          <div className="gf-intro-levels" aria-label="سطح‌های دسترسی">
            <span className="gf-intro-lv l3"><i>سطح 3</i><b>$100+</b><small>ورود فوری</small></span>
            <span className="gf-intro-lv l2"><i>سطح 2</i><b>$500+</b><small>EQ و BIG G</small></span>
            <span className="gf-intro-lv l1"><i>سطح 1</i><b>$2,000+</b><small>دسترسی کامل</small></span>
          </div>
          <div className="gf-intro-cta"><a className="gf-intro-btn" href="https://ghadimifinance.com/club/">ورود به G CLUB <span aria-hidden="true">←</span></a><a className="gf-intro-btn2" href="https://ghadimifinance.com/club/track/">کارنامه زنده</a></div>
        </div>
        <div className="gf-intro-visual" aria-hidden="true">
          <div className="gf-intro-phone">
            <div className="gf-intro-notch"/>
            <div className="gf-intro-top"><span className="gf-intro-dot"/>G CLUB<em>زنده</em></div>
            <div className="gf-intro-toast">سیگنال جدید · الگوریتم EQ</div>
            <div className="gf-intro-card">
              <div className="gf-intro-row1"><b>XAUUSD</b><span className="gf-intro-side">SELL</span><small>M15</small></div>
              <div className="gf-intro-lvls"><div><small>ورود</small><b>3550.67</b></div><div className="sl"><small>حد ضرر</small><b>3568.58</b></div><div className="tp"><small>خروج</small><b>3478.63</b></div></div>
              <div className="gf-intro-steps"><span>ورود</span><span>ریسک‌فری</span><span>TP2</span><span>TP4 ✓</span></div>
              <svg className="gf-intro-spark" viewBox="0 0 200 60" preserveAspectRatio="none"><polyline points="0,14 18,10 34,16 50,8 66,12 82,22 98,20 114,30 130,28 146,38 162,36 178,48 200,52"/></svg>
            </div>
            <div className="gf-intro-mini"><div><small>کارنامه هفته · EQ AUTO</small><b>+7%</b></div><div className="gf-intro-bars"><i className="n" style={{'--h':'30%'}}/><i style={{'--h':'45%'}}/><i style={{'--h':'60%'}}/><i style={{'--h':'80%'}}/><i style={{'--h':'100%'}}/></div></div>
            <div className="gf-intro-tabs"><i className="on"/><i/><i/><i/><i/></div>
          </div>
          <div className="gf-intro-orbit"><span>نوتیف</span><span>تلگرام</span><span>ایمیل</span><span>MT5</span></div>
        </div>
      </div>
    </section>
  )
}

export default GClubIntro
