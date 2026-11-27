import {
  ArrowRight,
  BadgeCheck,
  BookOpen,
  Check,
  Ear,
  FileAudio,
  Hand,
  Landmark,
  MessageCircle,
  Mic,
  Package,
  PhoneCall,
  ScrollText,
  ShieldCheck,
  Store,
  Sunrise,
  Truck,
  WifiOff,
} from 'lucide-react'
import { useState, type FormEvent, type ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { Logo, ThemeToggle } from '../components/common'
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from '../components/ui/accordion'
import { Badge } from '../components/ui/badge'
import { Button } from '../components/ui/button'
import { Card } from '../components/ui/card'
import { Input, Label } from '../components/ui/input'
import { useApp } from '../context/AppContext'
import { useReveal } from '../lib/hooks'
import { cn } from '../lib/utils'

/**
 * Login page that also tells the product story: what EchoForge is, why it matters,
 * how it works and the business model. No authentication yet: Login opens Home.
 */
export default function Login() {
  const navigate = useNavigate()
  const goIn = () => navigate('/home')
  useReveal()

  return (
    <div className="bg-background text-foreground transition-colors duration-300">
      <TopNav onLogin={goIn} />
      <Hero onLogin={goIn} />
      <StatsStrip />
      <Problem />
      <HowItWorks />
      <Features />
      <WhyVoice />
      <BusinessModel onLogin={goIn} />
      <Impact />
      <Trust />
      <Faq />
      <ClosingCta onLogin={goIn} />
      <Footer />
    </div>
  )
}

/* ---------- Layout helpers ---------- */

function Section({ id, children, className }: { id?: string; children: ReactNode; className?: string }) {
  return (
    <section id={id} className={cn('scroll-mt-16 px-4 py-16 sm:px-6 sm:py-24', className)}>
      <div className="reveal mx-auto max-w-6xl">{children}</div>
    </section>
  )
}

function SectionHead({ eyebrow, title, sub, inverted = false, align = 'center' }: { eyebrow: string; title: string; sub?: string; inverted?: boolean; align?: 'center' | 'left' }) {
  return (
    <div className={cn('mb-12 max-w-2xl', align === 'center' && 'mx-auto text-center')}>
      <p className={cn('text-sm font-semibold uppercase tracking-wider', inverted ? 'text-primary' : 'text-primary-text')}>{eyebrow}</p>
      <h2 className={cn('mt-3 text-4xl font-semibold sm:text-5xl', inverted ? 'text-inverse-foreground' : 'text-foreground')}>{title}</h2>
      {sub && <p className={cn('mt-4 text-lg leading-relaxed', inverted ? 'text-inverse-muted' : 'text-muted-foreground')}>{sub}</p>}
    </div>
  )
}

function IconTile({ children, className }: { children: ReactNode; className?: string }) {
  return <span className={cn('grid size-10 shrink-0 place-items-center rounded-xl bg-primary-soft text-primary-text transition-transform duration-300 ease-spring group-hover:-rotate-6 group-hover:scale-110 [&_svg]:size-5', className)}>{children}</span>
}

// HashRouter owns the URL hash, so in-page anchors scroll manually.
function scrollTo(e: React.MouseEvent, href: string) {
  e.preventDefault()
  document.querySelector(href)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

/* ---------- Nav + hero ---------- */

function TopNav({ onLogin }: { onLogin: () => void }) {
  const links = [
    ['#how', 'How it works'],
    ['#features', 'Features'],
    ['#model', 'Pricing'],
    ['#faq', 'FAQ'],
  ]
  return (
    <header className="sticky top-0 z-40 border-b border-border bg-background/80 backdrop-blur-md transition-colors duration-300">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4 sm:px-6">
        <Logo />
        <nav className="hidden items-center gap-8 text-sm font-medium text-muted-foreground md:flex">
          {links.map(([href, label]) => (
            <a key={href} href={href} className="relative transition-colors after:absolute after:-bottom-1 after:left-0 after:h-0.5 after:w-full after:origin-left after:scale-x-0 after:rounded-full after:bg-primary after:transition-transform after:duration-300 hover:text-foreground hover:after:scale-x-100" onClick={(e) => scrollTo(e, href!)}>
              {label}
            </a>
          ))}
        </nav>
        <div className="flex items-center gap-2">
          <ThemeToggle />
          <Button onClick={onLogin}>Log in</Button>
        </div>
      </div>
    </header>
  )
}

function Hero({ onLogin }: { onLogin: () => void }) {
  return (
    <section className="relative overflow-hidden border-b border-border px-4 pb-16 pt-12 sm:px-6 sm:pb-24 sm:pt-20">
      <div aria-hidden className="pointer-events-none absolute inset-0" style={{ background: 'radial-gradient(50% 60% at 85% 20%, var(--glow), transparent 70%), radial-gradient(40% 50% at 0% 100%, var(--glow), transparent 70%)' }} />
      <div className="relative mx-auto grid max-w-6xl items-center gap-12 lg:grid-cols-[1.1fr_0.9fr]">
        <div className="stagger">
          <div>
            <Badge variant="outline" className="rounded-full px-3 py-1 text-sm">
              <span className="relative flex size-2">
                <span className="absolute inline-flex size-full animate-ping rounded-full bg-primary opacity-60" />
                <span className="relative inline-flex size-2 rounded-full bg-primary" />
              </span>
              Voice-first bookkeeping for kirana stores
            </Badge>
          </div>
          <h1 className="mt-6 text-5xl font-semibold leading-[1.04] sm:text-6xl lg:text-7xl">
            Bolo. <span className="bg-gradient-to-r from-primary to-primary-hover bg-clip-text text-transparent">Khata likh jaaye.</span>
          </h1>
          <p className="mt-5 max-w-xl text-lg leading-relaxed text-muted-foreground">
            EchoForge lets shop owners record udhaar, bills, stock and prices by speaking Hindi, English or Hinglish. A polite AI collects dues by phone, and every entry builds a Lending Passport that banks can rely on.
          </p>
          <ul className="mt-6 grid max-w-lg grid-cols-2 gap-x-6 gap-y-2 text-sm text-subtle">
            {['No typing needed', 'Voice clip proof for every entry', 'AI collection calls', 'Bank-ready records'].map((p) => (
              <li key={p} className="flex items-center gap-2">
                <Check className="size-4 text-primary-text" /> {p}
              </li>
            ))}
          </ul>
          <LoginCard onLogin={onLogin} />
        </div>
        <PhoneMockup />
      </div>
    </section>
  )
}

function LoginCard({ onLogin }: { onLogin: () => void }) {
  const { settings } = useApp()
  const [phone, setPhone] = useState('98765 00000')
  const submit = (e: FormEvent) => {
    e.preventDefault()
    onLogin()
  }
  return (
    <Card className="mt-8 max-w-md p-6 shadow-float transition-shadow duration-300 focus-within:shadow-glow">
      <form onSubmit={submit} aria-label="Log in">
        <h2 className="text-2xl font-semibold">Log in to your shop</h2>
        <p className="text-sm text-muted-foreground">{settings.shopName}</p>
        <div className="mt-5 space-y-2">
          <Label htmlFor="phone">Mobile number</Label>
          <div className="flex">
            <span className="inline-flex items-center rounded-l-lg border border-r-0 border-border bg-muted px-3 text-sm text-muted-foreground">+91</span>
            <Input id="phone" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} className="rounded-l-none" />
          </div>
        </div>
        <Button type="submit" size="lg" className="mt-4 w-full">
          Log in <ArrowRight className="size-4" />
        </Button>
        <p className="mt-3 text-center text-xs text-muted-foreground">Demo mode: no OTP yet. Sample shop data is loaded.</p>
      </form>
    </Card>
  )
}

function PhoneMockup() {
  return (
    <div className="mx-auto w-full max-w-[320px] animate-[slide-up_900ms_var(--ease-out-expo)_200ms_both]">
      <div className="rounded-[2.5rem] bg-inverse p-2.5 shadow-float ring-1 ring-border">
        <div className="overflow-hidden rounded-[2rem] bg-background">
          <div className="flex justify-center bg-card pt-2">
            <span className="h-5 w-24 rounded-full bg-inverse" />
          </div>
          <div className="border-b border-border bg-card px-4 pb-3 pt-3">
            <p className="text-[11px] text-muted-foreground">Gupta General Store</p>
            <p className="text-sm font-semibold">Namaste, Rakesh ji</p>
          </div>
          <div className="space-y-2.5 p-3">
            <div className="rounded-xl bg-gradient-to-br from-primary to-primary-hover p-3 text-primary-foreground shadow-glow">
              <p className="text-[11px] opacity-80">Aaj ki bikri</p>
              <p className="text-xl font-semibold tabular-nums">₹6,760</p>
              <div className="mt-2 flex h-1.5 gap-0.5 overflow-hidden rounded-full">
                <span className="w-[60%] bg-primary-foreground" />
                <span className="w-[26%] bg-primary-foreground/55" />
                <span className="w-[14%] bg-primary-foreground/25" />
              </div>
            </div>
            <div className="rounded-xl border border-border bg-card p-3">
              <p className="text-[11px] text-muted-foreground">Kul udhaar baaki</p>
              <p className="text-lg font-semibold tabular-nums">₹6,844</p>
            </div>
            <div className="rounded-xl border border-border bg-card text-[11px]">
              <div className="flex justify-between border-b border-border px-3 py-2">
                <span className="font-medium">Fortune Oil 1L</span>
                <span className="text-destructive">3 din bacha</span>
              </div>
              <div className="flex justify-between px-3 py-2">
                <span className="font-medium">Verma ji</span>
                <span className="text-destructive">45 din se baaki</span>
              </div>
            </div>
            <div className="rounded-xl bg-muted p-3 text-[11px]">
              <p className="italic text-subtle">“Sharma ji, do kilo atta, ek Fortune, udhaar”</p>
              <p className="mt-1 font-semibold text-primary-text">Total ₹255 · Sahi hai?</p>
            </div>
          </div>
          <div className="flex flex-col items-center border-t border-border bg-card pb-5 pt-4">
            <span className="relative grid size-14 place-items-center rounded-full bg-gradient-to-b from-primary to-primary-hover text-primary-foreground shadow-glow">
              <span className="absolute inset-0 animate-wave rounded-full bg-primary/40" />
              <Mic className="relative size-6" />
            </span>
            <span className="mt-1.5 text-[11px] text-muted-foreground">Dabaake boliye</span>
          </div>
        </div>
      </div>
    </div>
  )
}

function StatsStrip() {
  const stats = [
    ['12–20M', 'kirana shops in India'],
    ['~25', 'credit sales a day never reach the diary'],
    ['1 sentence', 'to record a complete bill'],
    ['0', 'usable records for banks today'],
  ]
  return (
    <div className="border-b border-border px-4 py-10 sm:px-6">
      <dl className="mx-auto grid max-w-6xl grid-cols-2 gap-8 md:grid-cols-4">
        {stats.map(([n, l]) => (
          <div key={l}>
            <dt className="font-display text-4xl font-semibold">{n}</dt>
            <dd className="mt-1 text-sm text-muted-foreground">{l}</dd>
          </div>
        ))}
      </dl>
    </div>
  )
}

/* ---------- Story ---------- */

function Problem() {
  const cards = [
    { icon: ScrollText, title: 'Udhaar on loose paper', body: 'Credit sales are scribbled on scraps during the evening rush. Entries get lost and money is never recovered.' },
    { icon: PhoneCall, title: 'Chasing dues is awkward', body: 'Asking neighbours for money strains relationships and leads to “maine itna nahi liya tha” arguments.' },
    { icon: Package, title: 'Stock from memory', body: 'Fast items run out, slow ones sit for months, and nobody notices until it costs money.' },
    { icon: Landmark, title: 'No records, no loan', body: 'When the shop needs money for stock, banks say no because there is nothing on paper to assess.' },
  ]
  return (
    <Section id="problem">
      <SectionHead eyebrow="The problem" title="Paper khata means lost money" sub="Every credit sale is a small risk, and collecting dues every month is a big headache." />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {cards.map(({ icon: Icon, title, body }) => (
          <Card key={title} className="lift group p-6">
            <IconTile className="bg-muted text-subtle">
              <Icon />
            </IconTile>
            <h3 className="mt-4 text-xl font-semibold">{title}</h3>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{body}</p>
          </Card>
        ))}
      </div>
    </Section>
  )
}

function HowItWorks() {
  const steps = [
    { icon: Mic, title: 'Speak', body: 'Hold the mic and talk the way you already do: “Sharma ji, 2 kilo atta, ek Fortune, udhaar.” The words appear live.' },
    { icon: Ear, title: 'Confirm', body: 'EchoForge reads the bill back with the total calculated in code and asks “Sahi hai?”. Say haan to save or nahi to fix it.' },
    { icon: FileAudio, title: 'Save with proof', body: 'Stock updates, the voice clip is kept as evidence and the customer gets a WhatsApp receipt.' },
    { icon: Landmark, title: 'Grow', body: 'AI calls collect dues politely, the morning plan says what to reorder and the Lending Passport fills up.' },
  ]
  return (
    <Section id="how" className="border-y border-border bg-background">
      <SectionHead eyebrow="How it works" title="From one sentence to a bank-ready record" sub="Nothing is saved without the owner’s confirmation. Buttons are always available as a backup." />
      <ol className="grid gap-4 md:grid-cols-4">
        {steps.map(({ icon: Icon, title, body }, i) => (
          <li key={title}>
            <Card className="lift group h-full p-6">
              <div className="flex items-center justify-between">
                <IconTile>
                  <Icon />
                </IconTile>
                <span className="text-sm font-medium tabular-nums text-muted-foreground">Step {i + 1}</span>
              </div>
              <h3 className="mt-4 text-xl font-semibold">{title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{body}</p>
            </Card>
          </li>
        ))}
      </ol>
    </Section>
  )
}

function Features() {
  const items = [
    { icon: BookOpen, title: 'Voice khata with proof', body: 'Every customer’s balance and Bharosa score in one list. Replay the owner’s own voice for any entry to settle disputes in seconds.' },
    { icon: PhoneCall, title: 'AI collection calls', body: 'Calls customers in their language, notes the promise date and sends a UPI link. Always polite.' },
    { icon: Package, title: 'Smart stock', body: 'Days of stock left with fast, slow and dead tags, so reorders happen before the shelf is empty.' },
    { icon: Sunrise, title: 'Morning plan, evening summary', body: '“Aaj 3 logon ko call karni hai, aur Fortune tel 3 din ka bacha hai.” Spoken every day.' },
    { icon: ShieldCheck, title: 'Lending Passport', body: 'A business health card and readiness score built from real sales, recovery and voice-backed records.' },
    { icon: WifiOff, title: 'Works on weak internet', body: 'Audio is queued and processed later, so nothing is lost at a busy counter.' },
  ]
  return (
    <Section id="features">
      <SectionHead eyebrow="Features" title="Everything a kirana counter needs" sub="Six simple screens with a large mic button on every one." />
      <div className="grid gap-x-8 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
        {items.map(({ icon: Icon, title, body }) => (
          <div key={title} className="group flex gap-4">
            <IconTile>
              <Icon />
            </IconTile>
            <div>
              <h3 className="text-xl font-semibold">{title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{body}</p>
            </div>
          </div>
        ))}
      </div>
    </Section>
  )
}

function WhyVoice() {
  const reasons = [
    { icon: Hand, title: 'Hands are busy', body: 'The owner is weighing, packing and taking cash. Speaking needs no hands.' },
    { icon: MessageCircle, title: 'Already said out loud', body: 'The khata is already spoken at the counter. EchoForge simply records it.' },
    { icon: BadgeCheck, title: 'Faster than tapping', body: 'One sentence beats ten taps, so records actually stay up to date.' },
    { icon: PhoneCall, title: 'Calls reach everyone', body: 'Phone collection works even for customers with basic phones.' },
  ]
  const flows = [
    ['Ramesh ko 450 udhaar', 'Ramesh ji ke ₹450 likh diye. Ab kul ₹1,650 baaki.'],
    ['Parle-G paanch carton aaya, 48 ka carton', '240 Parle-G jod diye. Ab stock 480.'],
    ['Atta 45 ka kar do', 'Atta ab ₹42 se ₹45. Theek hai?'],
    ['Aaj ka plan', 'Aaj 3 logon ko call karni hai, aur Fortune tel 3 din ka bacha hai.'],
  ]
  return (
    <Section id="why" className="border-y border-border bg-background">
      <div className="grid items-start gap-12 lg:grid-cols-2">
        <div>
          <SectionHead align="left" eyebrow="Why voice first" title="Built for owners who would rather talk than type" sub="Designed for shopkeepers aged 30 to 60 in towns and villages, many of whom aren’t comfortable typing or reading English." />
          <div className="-mt-4 grid gap-6 sm:grid-cols-2">
            {reasons.map(({ icon: Icon, title, body }) => (
              <div key={title} className="flex gap-3">
                <IconTile className="size-9">
                  <Icon />
                </IconTile>
                <div>
                  <h3 className="text-lg font-semibold">{title}</h3>
                  <p className="mt-1 text-sm text-muted-foreground">{body}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
        <Card className="p-5 sm:p-6">
          <p className="font-display text-xl font-semibold">Sample conversations</p>
          <p className="text-sm text-muted-foreground">Hindi and English mixed in one sentence</p>
          <ul className="mt-5 space-y-4">
            {flows.map(([said, reply]) => (
              <li key={said} className="space-y-2 text-sm">
                <p className="ml-auto w-fit max-w-[85%] rounded-2xl rounded-br-sm bg-primary px-4 py-2.5 font-medium text-primary-foreground">{said}</p>
                <p className="w-fit max-w-[85%] rounded-2xl rounded-bl-sm border border-border bg-muted px-4 py-2.5 text-subtle">{reply}</p>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </Section>
  )
}

function BusinessModel({ onLogin }: { onLogin: () => void }) {
  const plans = [
    { name: 'Free', price: '₹0', per: 'forever', who: 'For every kirana, to build the daily habit', points: ['Voice khata, bills and payments', 'Stock with days left and tags', 'Voice clip proof for every entry', 'Evening spoken summary'], featured: false },
    { name: 'Pro', price: '₹99', per: 'per month', who: 'Pays for itself when it recovers one overdue bill', points: ['Everything in Free', 'AI collection calls and UPI links', 'WhatsApp voice receipts', 'Morning reorder and call plan', 'Lending Passport sharing'], featured: true },
    { name: 'Partners', price: 'B2B', per: 'revenue share', who: 'Banks, NBFCs and distributors', points: ['Lenders pay per verified Lending Passport', 'Referral fee on loans disbursed', 'Anonymised demand insights for distributors', 'Reorders routed to local distributors'], featured: false },
  ]
  return (
    <Section id="model">
      <SectionHead eyebrow="Business model" title="Free for the shop, valuable to lenders" sub="Owners start free. Pro costs less than one recovered udhaar. Lenders and distributors pay for the trusted data a shop chooses to share." />
      <div className="grid gap-6 lg:grid-cols-3">
        {plans.map((p) => (
          <Card key={p.name} className={cn('lift relative flex flex-col p-7', p.featured && 'border-primary shadow-glow ring-1 ring-primary lg:-translate-y-2')}>
            {p.featured && (
              <Badge variant="solid" className="absolute -top-3 left-7 rounded-full px-3 py-1">
                Recommended
              </Badge>
            )}
            <h3 className="text-2xl font-semibold">{p.name}</h3>
            <p className="mt-1 text-sm text-muted-foreground">{p.who}</p>
            <p className="mt-6 flex items-baseline gap-1.5">
              <span className="font-display text-5xl font-semibold">{p.price}</span>
              <span className="text-sm text-muted-foreground">{p.per}</span>
            </p>
            <ul className="mt-6 flex-1 space-y-3 text-sm">
              {p.points.map((pt) => (
                <li key={pt} className="flex gap-2.5">
                  <Check className="mt-0.5 size-4 shrink-0 text-primary-text" />
                  <span className="text-subtle">{pt}</span>
                </li>
              ))}
            </ul>
            {p.name !== 'Partners' ? (
              <Button className="mt-8 w-full" size="lg" variant={p.featured ? 'default' : 'outline'} onClick={onLogin}>
                Try the demo shop
              </Button>
            ) : (
              <Button className="mt-8 w-full" size="lg" variant="outline" disabled>
                Partnerships coming soon
              </Button>
            )}
          </Card>
        ))}
      </div>
      <div className="mt-12 grid gap-8 border-t border-border pt-10 sm:grid-cols-3">
        {[
          { icon: Store, title: 'Shop', body: 'Speaks entries, recovers more udhaar and gets a loan when it needs stock.' },
          { icon: Landmark, title: 'Lender', body: 'Gets voice-backed sales and repayment history for shops it could not assess before.' },
          { icon: Truck, title: 'Distributor', body: 'Sees what sells and what is running out, and supplies faster.' },
        ].map(({ icon: Icon, title, body }) => (
          <div key={title} className="flex gap-3">
            <IconTile className="bg-muted text-subtle">
              <Icon />
            </IconTile>
            <div>
              <p className="font-display text-xl font-semibold">{title}</p>
              <p className="mt-1 text-sm text-muted-foreground">{body}</p>
            </div>
          </div>
        ))}
      </div>
    </Section>
  )
}

function Impact() {
  const targets = [
    ['95%', 'of voice entries saved correctly after confirmation'],
    ['50%', 'less daily bookkeeping time than paper'],
    ['+20%', 'more overdue udhaar recovered within 60 days'],
    ['70%', 'of owners still using it daily after month one'],
    ['30%', 'of shops lending-ready within 90 days'],
  ]
  return (
    <Section id="impact" className="bg-inverse">
      <SectionHead inverted eyebrow="Impact targets" title="If owners keep speaking, everything else follows" sub="These are targets, not results. The app has not been tested with real shops yet." />
      <dl className="grid gap-px overflow-hidden rounded-xl bg-white/10 sm:grid-cols-2 lg:grid-cols-5">
        {targets.map(([n, l]) => (
          <div key={l} className="bg-inverse p-6 transition-colors duration-300 hover:bg-white/[0.04]">
            <dt className="font-display text-4xl font-semibold text-primary">{n}</dt>
            <dd className="mt-2 text-sm text-inverse-muted">{l}</dd>
          </div>
        ))}
      </dl>
    </Section>
  )
}

function Trust() {
  const items = [
    { icon: Ear, title: 'Read back before saving', body: 'Every entry waits for a “haan”. Low confidence prompts “Thoda shor hai, ek baar phir boliye.”' },
    { icon: FileAudio, title: 'Voice clip as evidence', body: 'Each entry keeps its recording, so a dispute is settled by playing it back.' },
    { icon: ShieldCheck, title: 'Consent first', body: 'Customers are called or messaged only after the owner records their spoken consent.' },
    { icon: PhoneCall, title: 'Respectful calls', body: '8 AM to 7 PM only, at most twice a week. “Call mat karo” switches the customer to WhatsApp.' },
    { icon: WifiOff, title: 'Offline queue', body: 'Audio is stored and processed later: “Baad mein process hoga.”' },
    { icon: Landmark, title: 'Maths in code, not AI', body: 'The AI only understands the sentence. Totals, balances and scores are calculated by the app.' },
  ]
  return (
    <Section id="trust">
      <SectionHead eyebrow="Trust and safety" title="One wrong entry breaks trust, so we check twice" />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {items.map(({ icon: Icon, title, body }) => (
          <Card key={title} className="lift group flex gap-4 p-5">
            <IconTile>
              <Icon />
            </IconTile>
            <div>
              <h3 className="text-lg font-semibold">{title}</h3>
              <p className="mt-1 text-sm text-muted-foreground">{body}</p>
            </div>
          </Card>
        ))}
      </div>
    </Section>
  )
}

function Faq() {
  const qs = [
    ['Do I need to read or type?', 'No. Hold the mic and speak. The app reads everything back and asks “Sahi hai?”. Buttons and a typing box appear only if it cannot understand you twice.'],
    ['What if I say something wrong?', 'Say “nahi nahi” or “galat” and the new value replaces the old one. Say “ruko” to stop. Nothing is saved without your “haan”.'],
    ['What if two customers have the same name?', 'EchoForge asks, for example “Gali 4 wale ya Station Road wale?”, and saves only after you choose.'],
    ['Will customers be upset by AI calls?', 'Calls are polite, introduce themselves as the shop’s AI assistant, run only from 8 AM to 7 PM and at most twice a week. Customers can choose WhatsApp only.'],
    ['How does a bank use the Lending Passport?', 'It shows steady daily sales, how much udhaar is recovered and voice-backed records. You decide if and when to share it.'],
    ['Is my data safe?', 'Shop and customer data stays private, and nothing is shared without your spoken consent.'],
  ]
  return (
    <Section id="faq" className="border-t border-border bg-background">
      <SectionHead eyebrow="FAQ" title="Frequently asked questions" />
      <Card className="mx-auto max-w-3xl px-6">
        <Accordion type="single" collapsible>
          {qs.map(([q, a]) => (
            <AccordionItem key={q} value={q!}>
              <AccordionTrigger>{q}</AccordionTrigger>
              <AccordionContent>{a}</AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </Card>
    </Section>
  )
}

function ClosingCta({ onLogin }: { onLogin: () => void }) {
  return (
    <section className="px-4 py-16 sm:px-6">
      <div className="reveal relative mx-auto flex max-w-6xl flex-col items-start justify-between gap-6 overflow-hidden rounded-3xl bg-gradient-to-br from-primary to-primary-hover px-8 py-12 text-primary-foreground shadow-glow sm:flex-row sm:items-center sm:px-12">
        <span aria-hidden className="pointer-events-none absolute -right-16 -top-24 size-72 rounded-full bg-primary-foreground/10" />
        <div className="relative">
          <h2 className="text-3xl font-semibold sm:text-4xl">Aapki dukaan. Aapki awaaz.</h2>
          <p className="mt-2 opacity-80">Open the demo shop with 20 items, 8 customers and 40 days of sales.</p>
        </div>
        <Button size="lg" variant="outline" className="relative border-transparent bg-card text-primary-text hover:bg-muted" onClick={onLogin}>
          Log in to demo <ArrowRight className="size-4" />
        </Button>
      </div>
    </section>
  )
}

function Footer() {
  return (
    <footer className="border-t border-border px-4 py-8 sm:px-6">
      <div className="mx-auto flex max-w-6xl flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
        <Logo />
        <p className="text-sm text-muted-foreground">Voice-first khata, stock and credit for India’s kirana shops. Prototype, 2026.</p>
      </div>
    </footer>
  )
}
