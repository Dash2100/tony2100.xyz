import { Link } from 'react-router-dom';
import Page from '../components/Page.jsx';
import useSeo from '../seo.js';

export default function NotFound() {
  useSeo({ title: '找不到頁面', path: window.location.pathname, noindex: true });
  return (
    <Page className="w-full p-4 md:p-8 lg:p-16 max-w-225 mx-auto flex flex-col items-center gap-6 text-center py-20">
      <h1 className="text-2xl md:text-3xl font-bold text-[var(--ink)] noto-font">找不到這個頁面</h1>
      <p className="text-[var(--ink)]/80 noto-font">網址可能打錯了，或是這個頁面已經搬家。</p>
      <Link to="/" className="text-[var(--accent)] underline noto-font">回到首頁</Link>
    </Page>
  );
}
