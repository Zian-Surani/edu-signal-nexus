export default function Footer() {
  return (
    <footer className="py-32 px-10 border-t border-white/5 bg-surface-container-lowest relative overflow-hidden mt-32">
      <div className="absolute inset-0 holographic-grid opacity-5 pointer-events-none"></div>
      <div className="max-w-7xl mx-auto flex flex-col md:flex-row justify-between items-start gap-20">
        <div className="space-y-8">
          <span className="text-3xl font-black tracking-tighter text-white">EduFeedback</span>
          <p className="text-on-surface/40 max-w-sm text-lg leading-relaxed">
            Sovereign intelligence for institutions that refuse to stagnate. Built for the era of absolute transparency.
          </p>
          <div className="flex gap-4">
            <div className="w-10 h-10 rounded-full bg-white/5 border border-white/10 flex items-center justify-center hover:bg-white/10 transition-colors cursor-pointer">
              <span className="material-symbols-outlined text-sm">public</span>
            </div>
            <div className="w-10 h-10 rounded-full bg-white/5 border border-white/10 flex items-center justify-center hover:bg-white/10 transition-colors cursor-pointer">
              <span className="material-symbols-outlined text-sm">shield</span>
            </div>
          </div>
        </div>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-16">
          <div className="space-y-6">
            <h4 className="font-bold text-sm uppercase tracking-[0.3em] text-primary">System</h4>
            <ul className="space-y-4 text-sm text-on-surface/40">
              <li className="hover:text-white transition-colors cursor-pointer">Neural Core</li>
              <li className="hover:text-white transition-colors cursor-pointer">Risk Prophecy</li>
              <li className="hover:text-white transition-colors cursor-pointer">Sentiment API</li>
            </ul>
          </div>
          <div className="space-y-6">
            <h4 className="font-bold text-sm uppercase tracking-[0.3em] text-primary">Intelligence</h4>
            <ul className="space-y-4 text-sm text-on-surface/40">
              <li className="hover:text-white transition-colors cursor-pointer">Copilot</li>
              <li className="hover:text-white transition-colors cursor-pointer">Data Sovereignty</li>
              <li className="hover:text-white transition-colors cursor-pointer">Deep Reasoning</li>
            </ul>
          </div>
          <div className="space-y-6">
            <h4 className="font-bold text-sm uppercase tracking-[0.3em] text-primary">Company</h4>
            <ul className="space-y-4 text-sm text-on-surface/40">
              <li className="hover:text-white transition-colors cursor-pointer">Manifesto</li>
              <li className="hover:text-white transition-colors cursor-pointer">Infrastructure</li>
              <li className="hover:text-white transition-colors cursor-pointer">Security Lab</li>
            </ul>
          </div>
          <div className="space-y-6">
            <h4 className="font-bold text-sm uppercase tracking-[0.3em] text-primary">Legal</h4>
            <ul className="space-y-4 text-sm text-on-surface/40">
              <li className="hover:text-white transition-colors cursor-pointer">Ethics Protocol</li>
              <li className="hover:text-white transition-colors cursor-pointer">Compliance</li>
              <li className="hover:text-white transition-colors cursor-pointer">Privacy Seal</li>
            </ul>
          </div>
        </div>
      </div>
      <div className="max-w-7xl mx-auto pt-32 flex flex-col md:flex-row justify-between items-center gap-6 text-[10px] font-mono uppercase tracking-[0.4em] text-on-surface/20">
        <span>&copy; 2024 EduFeedback Intelligence Corp.</span>
        <div className="flex items-center gap-4">
          <span className="w-1.5 h-1.5 bg-green-500 rounded-full animate-pulse"></span>
          <span>All Data Encrypted via Neural-Shield protocol v4.2</span>
        </div>
      </div>
    </footer>
  );
}
