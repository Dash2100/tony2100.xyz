import { Link } from 'react-router-dom';
import Page from '../components/Page.jsx';
import PostCard from '../components/PostCard.jsx';
import Status from '../components/Status.jsx';
import useTypewriter from '../hooks/useTypewriter.js';
import useSeo from '../seo.js';
import { usePosts, failed, retryPosts, prefetchPost, getFeatured, getAllTags } from '../data.js';

const TYPE_TEXTS = [
  '每個成功的男人背後，都有一條脊椎',
  '如果你願意多花一點時間了解我，你會發現你多花了一點時間',
  '我覺得這件事撇除不好玩的部分，其實都蠻好玩的',
  '注意!!!!!!!!!!!!!     感謝你的注意。',
  '為什麼警察不直接去監獄裡抓人?',
  '在成功路上，一定有紅綠燈',
  '在哪裡跌倒，就在哪裡睡覺',
  '每天喝一罐10%的蘋果汁，10天後你就吃了一顆蘋果',
  '你有什麼不開心的事? 講出來讓大家開心一下嘛',
  '如果你現在在看手機，代表你手機在你手上',
  '如果覺得冷，就蹲在牆角，因為那裡有90度',
  '研表究明，手機長期不充電，就會沒電',
  '只要每天省下買一杯奶茶的錢，十天後就能買十杯奶茶',
  '經證實，人在清醒的時候通常都沒在睡覺',
  '什麼是大數據，我只聽過陳樹據',
  '我能預測未來，比如你看完這句話後會看下一句話',
];

export default function Home() {
  const typed = useTypewriter(TYPE_TEXTS);
  const posts = usePosts();
  const featured = posts ? getFeatured(posts, 3) : [];
  const tags = posts ? getAllTags(posts) : [];
  useSeo({ path: '/', keywords: tags.map((t) => t.tag) });

  return (
    <Page className="w-full items-center px-5 py-6 sm:p-8 lg:p-16 max-w-325 mx-auto flex flex-col gap-5 md:gap-8">
      {/* Cover */}
      <div className="relative w-full h-40 sm:h-52 md:h-67.5 rounded-3xl md:rounded-[35px] mx-auto bg-[var(--card-2)] text-[var(--ink)] font-bold shadow-inner overflow-hidden flex items-center justify-center mt-1 md:mt-0">
        <img src="/imgs/home-cover.png" alt="Home Cover"
          className="home-cover absolute w-full h-full object-cover z-10" />
        <span className="z-50 flex-col gap-1.5 md:gap-4 absolute flex w-full">
          {/* fluid size: as large as the phone allows, capped so it never
              wraps or overflows (~24px on 320px screens, ~30px from 400px up) */}
          <h1 className="text-[clamp(1.5rem,7.5vw,1.875rem)] md:text-3xl lg:text-4xl whitespace-nowrap text-center px-4">Tony2100's Life Log</h1>
          <div className="relative w-full min-h-6 md:min-h-9 lg:min-h-12">
            <p className="absolute inset-0 text-base sm:text-lg md:text-2xl lg:text-3xl text-center px-4 flex items-start justify-center">
              {typed}
            </p>
          </div>
        </span>
      </div>

      {/* Posts + sidebar */}
      <div className="w-full flex xl:flex-row flex-col gap-5 md:gap-6 relative items-start">
        <div className="xl:flex-1 min-w-0 w-full grid grid-cols-1 sm:grid-cols-2 xl:flex xl:flex-col gap-4 sm:gap-5">
          {posts
            ? posts.map((p) => <PostCard key={p.slug} post={p} />)
            : <div className="sm:col-span-2"><Status error={failed('posts')} onRetry={retryPosts} /></div>}
        </div>

        <div className="flex flex-col gap-6 sticky top-4 self-start w-full xl:w-75 z-20 h-fit shrink-0">
          {/* Featured */}
          <div className="w-full h-fit bg-[var(--card)] border border-[var(--ink)]/20 shadow-inner rounded-3xl md:rounded-[35px] p-5 sm:p-6 flex flex-col gap-4">
            <div className="flex justify-between items-center">
              <h2 className="text-[var(--ink)] text-lg md:text-[22px] font-semibold noto-font">熱門文章</h2>
              <Link to="/posts" className="text-[var(--ink)] text-xs md:text-sm font-semibold noto-font border border-[var(--ink)]/20 px-3 md:px-4 rounded-[10px] shadow-inner h-7 md:h-8 flex items-center hover:bg-[var(--card-2)] transition-all duration-200 ease-in-out">更多</Link>
            </div>
            <div className="flex flex-col gap-4">
              {featured.map((p) => (
                <Link key={p.slug} to={`/post/${p.slug}`}
                  onMouseEnter={() => prefetchPost(p.slug)} onFocus={() => prefetchPost(p.slug)}
                  onTouchStart={() => prefetchPost(p.slug)}
                  className="flex flex-col border border-[var(--ink)]/20 w-full px-4 py-2.5 rounded-[15px] shadow-inner gap-0.5 cursor-pointer hover:bg-[var(--card-2)] transition-all duration-200 ease-in-out">
                  <p className="text-[var(--ink)] text-base noto-font truncate">{p.title}</p>
                  <div className="flex gap-1">
                    <img src="/imgs/icon/date.svg" alt="Calendar Icon" className="h-4 w-4 my-auto" />
                    <p className="text-[var(--ink)] text-sm noto-font">{p.dateText}</p>
                  </div>
                </Link>
              ))}
            </div>
          </div>

          {/* Tag cloud */}
          <div className="w-full h-fit bg-[var(--card)] border border-[var(--ink)]/20 shadow-inner rounded-3xl md:rounded-[35px] p-5 sm:p-6 flex flex-col gap-4">
            <h2 className="text-[var(--ink)] text-lg md:text-[22px] font-semibold noto-font">文章標籤</h2>
            <div className="flex flex-wrap gap-2 md:gap-3">
              {tags.map(({ tag, count }) => (
                <Link key={tag} to={`/posts?tag=${encodeURIComponent(tag)}`}
                  className="text-[var(--ink)] text-[15px] md:text-base px-3 md:px-4 py-1 noto-font border border-[var(--ink)]/20 rounded-[10px] shadow-inner w-fit hover:bg-[var(--card-2)] transition-all duration-200 ease-in-out cursor-pointer">
                  {tag} <span className="opacity-60">{count}</span>
                </Link>
              ))}
            </div>
          </div>
        </div>
      </div>
    </Page>
  );
}
