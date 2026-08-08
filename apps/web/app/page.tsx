import Image from 'next/image';
import Link from 'next/link';

import { ThemeToggle } from '../components/theme-toggle';

const portals = [
  { href: '/merchant/login', label: '我是品牌方', description: '发布需求，找到合适的创作者与机构。' },
  { href: '/creator/login', label: '我是创作者', description: '展示作品，承接合作并管理收益。' },
  { href: '/mcn/login', label: '我是 MCN 机构', description: '管理达人资源，协同项目与结算。' },
];

const campaignRows = [
  { title: '沁润保湿系列 · 小红书种草', partner: '珀莱雅 × 星曜文化', deadline: '2026-08-20 截止', budget: '预算 ¥320,000', image: '/images/campaign-serum.png', state: '进行中' },
  { title: '无线耳机新品 · 抖音开箱', partner: '小米 × 云起 MCN', deadline: '2026-08-15 截止', budget: '预算 ¥180,000', image: '/images/campaign-earbuds.png', state: '待执行' },
  { title: '跑鞋新品上市 · 全域测评', partner: '安踏 × 跃动星球', deadline: '2026-08-25 截止', budget: '预算 ¥250,000', image: '/images/campaign-shoe.png', state: '进行中' },
];

const milestones = [
  ['01', '发现机会', '智能匹配合作机会', '完成'],
  ['02', '共创提案', '协同提案与报价', '完成'],
  ['03', '合同签署', '在线签署与归档', '进行中'],
  ['04', '项目执行', '进度管理与内容协同', '待开始'],
  ['05', '结算对账', '对账结算与开票', '待开始'],
];

export default function HomePage() {
  return (
    <main className="home-shell">
      <header className="home-nav">
        <Link aria-label="COLLAB / ONE 首页" className="wordmark" href="/">
          COLLAB <span>/</span> ONE
        </Link>
        <nav aria-label="主导航" className="home-nav__links">
          <a href="#workspace">工作台</a>
          <a href="#workflow">协作流程</a>
          <a href="#roles">角色入口</a>
        </nav>
        <div className="home-nav__actions">
          <ThemeToggle />
          <Link className="button button--quiet" href="/merchant/login">登录</Link>
          <Link className="button button--primary" href="/merchant/login">创建推广</Link>
        </div>
      </header>

      <section className="home-hero" id="workspace">
        <div className="home-hero__copy">
          <p className="eyebrow">CREATOR COLLABORATION OS</p>
          <h1>在同一个协作空间，<br />让好合作发生。</h1>
          <p className="home-hero__lede">连接品牌方、创作者与 MCN 机构，从商机到结案，让每一次合作都有可追溯的进度、审核与资金记录。</p>
          <Link className="button button--primary button--large" href="/merchant/login">创建推广</Link>

          <div className="role-links" id="roles">
            {portals.map((portal) => (
              <Link className="role-link" href={portal.href} key={portal.href}>
                <span className="role-link__label">{portal.label}</span>
                <span>{portal.description}</span>
              </Link>
            ))}
          </div>
        </div>

        <section aria-label="推广项目概览" className="workspace-preview">
          <div className="workspace-list">
            <div className="workspace-list__heading">
              <div>
                <p className="eyebrow">WORKSPACE</p>
                <h2>我的推广</h2>
              </div>
              <span className="quiet-count">共 12 个</span>
            </div>
            <div className="workspace-tabs" role="tablist" aria-label="推广状态">
              <button aria-selected="true" role="tab" type="button">全部 12</button>
              <button aria-selected="false" role="tab" type="button">进行中 6</button>
              <button aria-selected="false" role="tab" type="button">待执行 3</button>
            </div>
            <div className="campaign-list">
              {campaignRows.map((campaign, index) => (
                <article className={`campaign-row ${index === 0 ? 'campaign-row--selected' : ''}`} key={campaign.title}>
                  <Image alt={`${campaign.title}推广素材`} className="campaign-row__image" height={96} priority={index === 0} src={campaign.image} width={96} />
                  <div className="campaign-row__copy">
                    <div className="campaign-row__title"><h3>{campaign.title}</h3><span className={`state state--${campaign.state === '进行中' ? 'active' : 'pending'}`}>{campaign.state}</span></div>
                    <p>{campaign.partner}</p>
                    <p className="campaign-row__meta">{campaign.deadline} <span>{campaign.budget}</span></p>
                  </div>
                </article>
              ))}
            </div>
            <Link className="text-link" href="/merchant/login">查看全部推广</Link>
          </div>

          <aside className="workflow-panel" id="workflow">
            <div className="workflow-panel__heading">
              <p className="eyebrow">ACTIVE CAMPAIGN</p>
              <h2>沁润保湿系列 · 小红书种草</h2>
              <span className="state state--active">进行中</span>
            </div>
            <dl className="campaign-facts">
              <div><dt>合作类型</dt><dd>种草推广</dd></div>
              <div><dt>预算</dt><dd>¥320,000</dd></div>
              <div><dt>截止日期</dt><dd>08 · 20</dd></div>
            </dl>
            <ol className="milestone-list">
              {milestones.map(([number, title, detail, state]) => (
                <li className={`milestone milestone--${state === '完成' ? 'complete' : state === '进行中' ? 'current' : 'future'}`} key={number}>
                  <span className="milestone__number">{number}</span>
                  <div><h3>{title}</h3><p>{detail}</p></div>
                  <span className="milestone__state">{state}</span>
                </li>
              ))}
            </ol>
            <Link className="text-link text-link--panel" href="/merchant/login">查看项目详情</Link>
          </aside>
        </section>
      </section>

      <section className="proof-strip" aria-label="平台数据">
        <div><span>10,582+</span><p>优质创作者</p></div>
        <div><span>3,128+</span><p>品牌方</p></div>
        <div><span>862+</span><p>MCN 机构</p></div>
        <div><span>98.6%</span><p>项目按时交付率</p></div>
        <div><span>4.9 / 5.0</span><p>合作满意度</p></div>
      </section>
    </main>
  );
}
