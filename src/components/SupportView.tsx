import React, { useState } from 'react';
import {
  HelpCircle,
  MessageSquare,
  ChevronDown,
  ChevronUp,
  Send,
  ShieldCheck,
  CheckCircle2,
  Clock,
  Zap,
  ExternalLink,
} from 'lucide-react';
import { QUANTUM_FAQS, QUANTUM_STATISTICS } from '../services/financialEngine.ts';
import { triggerHurrayEffect } from '../utils/celebration.ts';

export const SupportView: React.FC = () => {
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [expandedFaq, setExpandedFaq] = useState<number | null>(0);
  const [ticketSubject, setTicketSubject] = useState('');
  const [ticketCategory, setTicketCategory] = useState('deposit');
  const [ticketMessage, setTicketMessage] = useState('');
  const [ticketSubmitted, setTicketSubmitted] = useState(false);

  const categories = ['All', 'General', 'Investing', 'Partnership', 'Payouts'];

  const filteredFaqs = QUANTUM_FAQS.filter((f) => {
    if (selectedCategory === 'All') return true;
    return f.category === selectedCategory;
  });

  const handleTicketSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!ticketSubject || !ticketMessage) return;
    setTicketSubmitted(true);
    triggerHurrayEffect({
      badge: 'Ticket Dispatched',
      title: 'Support Request Logged',
      subtitle: 'Our institutional desk will respond via encrypted notification.',
      intensity: 'standard',
    });
    setTimeout(() => {
      setTicketSubject('');
      setTicketMessage('');
      setTicketSubmitted(false);
    }, 3000);
  };

  return (
    <div className="h-full flex flex-col justify-between overflow-hidden gap-3 animate-in fade-in duration-150">
      {/* Top Banner with Stats */}
      <div className="bg-[#141416] border border-[#242428] rounded-2xl p-3.5 sm:p-4 shrink-0 shadow-lg">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2">
              <h1 className="text-base sm:text-lg font-bold text-white tracking-tight">
                Institutional Help & Knowledge Base
              </h1>
              <span className="text-[10px] bg-[#0C2229] text-[#22D3EE] border border-[#14798D] px-2 py-0.5 rounded-full font-semibold">
                {QUANTUM_STATISTICS.regulatedBy}
              </span>
            </div>
            <p className="text-xs text-[#8E8E93] mt-0.5">
              24/7 dedicated support desk for arbitrage trading, fixed-term plans & cloud mining.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-2 text-xs bg-[#101012] border border-[#242428] px-3 py-1.5 rounded-xl">
              <span className="text-[#8E8E93]">Total Paid Out:</span>
              <span className="text-[#EAEAEA] font-bold tabular-nums">
                {QUANTUM_STATISTICS.totalPaidOut}
              </span>
            </div>
            <a
              href="https://t.me/indexacapitaltradessupport"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 text-xs font-semibold bg-[#0C2229] hover:bg-[#12333D] text-[#38BDF8] border border-[#14798D] px-3 py-1.5 rounded-xl transition cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Telegram Live Support</span>
              <ExternalLink className="w-3 h-3 opacity-80" />
            </a>
          </div>
        </div>

        {/* Category Filter Pills */}
        <div className="flex items-center gap-2 mt-3 pt-3 border-t border-[#242428] overflow-x-auto pb-1">
          {categories.map((cat) => (
            <button
              key={cat}
              onClick={() => {
                setSelectedCategory(cat);
                setExpandedFaq(null);
              }}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition cursor-pointer ${
                selectedCategory === cat
                  ? 'bg-[#EAEAEA] text-[#111113] text-white shadow-md shadow-sky-500/20'
                  : 'bg-[#101012] text-[#8E8E93] hover:text-white border border-[#242428]'
              }`}
            >
              {cat} FAQs
            </button>
          ))}
        </div>
      </div>

      {/* Main Dual Grid: FAQs & Instant Ticket Desk */}
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-3 overflow-hidden">
        {/* Left Column: Categorized Accordion FAQs */}
        <div className="lg:col-span-7 bg-[#141416] border border-[#242428] rounded-2xl p-4 flex flex-col justify-between overflow-hidden shadow-md">
          <div className="flex items-center justify-between mb-2 shrink-0">
            <div className="flex items-center gap-2">
              <HelpCircle className="w-4 h-4 text-[#EAEAEA]" />
              <h2 className="text-sm font-bold text-white tracking-tight">
                {selectedCategory} Frequently Asked Questions
              </h2>
            </div>
            <span className="text-xs text-[#8E8E93] font-medium">
              {filteredFaqs.length} Articles
            </span>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto space-y-2 pr-1">
            {filteredFaqs.map((faq, index) => {
              const isOpen = expandedFaq === index;
              return (
                <div
                  key={index}
                  className="bg-[#101012] border border-[#242428] rounded-xl overflow-hidden transition"
                >
                  <button
                    onClick={() => setExpandedFaq(isOpen ? null : index)}
                    className="w-full text-left p-3 flex items-center justify-between gap-3 text-xs font-semibold text-white hover:text-white transition cursor-pointer"
                  >
                    <span>{faq.question}</span>
                    {isOpen ? (
                      <ChevronUp className="w-4 h-4 text-[#EAEAEA] shrink-0" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-[#8E8E93] shrink-0" />
                    )}
                  </button>

                  {isOpen && (
                    <div className="p-3 pt-0 text-xs text-[#8E8E93] leading-relaxed border-t border-[#242428]/60 mt-1">
                      <p className="pt-2">{faq.answer}</p>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Right Column: Direct Ticket / Live Desk Submission */}
        <div className="lg:col-span-5 bg-[#141416] border border-[#242428] rounded-2xl p-4 flex flex-col justify-between shadow-md">
          <div className="shrink-0 mb-2">
            <div className="flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-[#EAEAEA]" />
              <h2 className="text-sm font-bold text-white tracking-tight">
                Direct Helpdesk Ticket
              </h2>
            </div>
            <p className="text-xs text-[#8E8E93] mt-1">
              Connect directly with our 24/7 institutional custody &amp; settlement desk.
            </p>
            <a
              href="https://t.me/indexacapitaltradessupport"
              target="_blank"
              rel="noopener noreferrer"
              className="mt-2.5 flex items-center justify-between gap-2 px-3 py-2 rounded-xl bg-[#0C2229] hover:bg-[#11303A] border border-[#14798D]/70 text-xs transition group"
            >
              <div className="flex items-center gap-2 min-w-0">
                <Send className="w-3.5 h-3.5 text-[#38BDF8] shrink-0" />
                <div className="min-w-0">
                  <span className="text-white font-semibold block truncate">Message Support on Telegram</span>
                  <span className="text-[10px] text-[#38BDF8] block truncate">@indexacapitaltradessupport</span>
                </div>
              </div>
              <ExternalLink className="w-3.5 h-3.5 text-[#38BDF8] shrink-0 group-hover:translate-x-0.5 transition-transform" />
            </a>
          </div>

          {ticketSubmitted ? (
            <div className="my-auto text-center p-6 bg-[#0C2229] border border-[#14798D] rounded-xl">
              <CheckCircle2 className="w-8 h-8 text-[#22D3EE] mx-auto mb-2" />
              <h3 className="text-sm font-bold text-white">Ticket Submitted Successfully</h3>
              <p className="text-xs text-[#38BDF8] mt-1">
                Ref: #QT-{Math.floor(100000 + Math.random() * 900000)} • Assigned to Duty Officer
              </p>
            </div>
          ) : (
            <form onSubmit={handleTicketSubmit} className="space-y-2.5 flex-1 flex flex-col justify-between">
              <div>
                <label className="text-[10px] text-[#8E8E93] uppercase font-semibold block mb-1">
                  Category
                </label>
                <select
                  value={ticketCategory}
                  onChange={(e) => setTicketCategory(e.target.value)}
                  className="w-full bg-[#101012] border border-[#242428] rounded-xl p-2.5 text-xs text-white focus:outline-none focus:border-white"
                >
                  <option value="deposit">Deposit & Crypto Rails</option>
                  <option value="plans">Trade Plans & 5% Daily ROI</option>
                  <option value="bots">Intelligent Bot Arbitrage</option>
                  <option value="mining">Mining Machine Leasing</option>
                  <option value="withdraw">Withdrawal & Settlement</option>
                  <option value="kyc">Compliance & Identity</option>
                </select>
              </div>

              <div>
                <label className="text-[10px] text-[#8E8E93] uppercase font-semibold block mb-1">
                  Subject
                </label>
                <input
                  type="text"
                  value={ticketSubject}
                  onChange={(e) => setTicketSubject(e.target.value)}
                  placeholder="e.g. Question on 24h payout cycle"
                  className="w-full bg-[#101012] border border-[#242428] rounded-xl p-2.5 text-xs text-white focus:outline-none focus:border-white"
                  required
                />
              </div>

              <div className="flex-1 flex flex-col">
                <label className="text-[10px] text-[#8E8E93] uppercase font-semibold block mb-1">
                  Message
                </label>
                <textarea
                  value={ticketMessage}
                  onChange={(e) => setTicketMessage(e.target.value)}
                  placeholder="Detail your inquiry..."
                  className="w-full flex-1 bg-[#101012] border border-[#242428] rounded-xl p-2.5 text-xs text-white focus:outline-none focus:border-white resize-none min-h-[70px]"
                  required
                />
              </div>

              <button
                type="submit"
                className="w-full py-2.5 px-4 bg-[#EAEAEA] text-[#111113] hover:bg-[#2094C7] text-white rounded-xl font-semibold text-xs flex items-center justify-center gap-2 shadow-md shadow-sky-500/20 transition cursor-pointer active:scale-98"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Submit Priority Ticket</span>
              </button>
            </form>
          )}

          <div className="mt-2.5 pt-2 border-t border-[#242428] flex flex-wrap items-center justify-between gap-2 text-[10px] text-[#8E8E93]">
            <span>Average response: &lt; 5 minutes</span>
            <div className="flex flex-wrap items-center gap-3">
              <a
                href="mailto:support@indexacapitaltrades.com"
                className="text-[#D4D4D8] hover:text-white hover:underline font-medium"
              >
                support@indexacapitaltrades.com
              </a>
              <a
                href="mailto:info@indexacapitaltrades.com"
                className="text-[#D4D4D8] hover:text-white hover:underline font-medium"
              >
                info@indexacapitaltrades.com
              </a>
              <a
                href="https://t.me/indexacapitaltradessupport"
                target="_blank"
                rel="noopener noreferrer"
                className="text-[#22D3EE] hover:underline font-medium"
              >
                t.me/indexacapitaltradessupport
              </a>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
