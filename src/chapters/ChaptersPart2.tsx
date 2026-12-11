import { POSITIONING_MODE_COMPARISON, REFERENCE_STANDARDS } from '../data/constellations';
import { EngineeringCallout } from '../components/common/Controls';
import { MathBlock, MathInline } from '../components/common/MathFormula';
import { Lab04PrnSpectrum } from '../components/labs/Lab04PrnSpectrum';
import { Lab05ErrorBudget } from '../components/labs/Lab05ErrorBudget';
import { Lab05bPositionAccuracy } from '../components/labs/Lab05bPositionAccuracy';
import { Lab06RtkConvergence } from '../components/labs/Lab06RtkConvergence';
import { SectionHeader } from '../components/layout/Navigation';
import { EARTH_RADIUS_M, EARTH_ROTATION_RATE, MU_EARTH, SPEED_OF_LIGHT } from '../sim/constants';

export function ChaptersPart2() {
  return (
    <>
      {/* ==================== CHAPTER 04 ==================== */}
      <article aria-labelledby="ch-4-signals">
        <SectionHeader
          id="ch-4-signals"
          chapterNumber="04"
          englishTag="PRN Autocorrelation, CDMA/FDMA & Carrier Phase"
          title="信号体制与测距机制：PRN 测距码、频谱调制与载波相位"
          lead="2 万公里高空发射功率仅数十瓦的卫星信号到达地面时微弱至约 −130 dBm，比环境热噪声还低 20 dB 以上。接收机正是借助直接序列扩频与伪随机码相关增益，在噪声海底精准提取纳秒级传播时延。"
        />

        <div className="space-y-4 text-sm leading-7 text-slate-300 sm:text-[15px]">
          <p>
            卫星通过<strong className="text-slate-100">直接序列扩频（DSSS, Direct-Sequence Spread Spectrum）</strong>将 50 bps 导航电文与高速
            <strong className="text-slate-100">伪随机噪声测距码（PRN, Pseudo-Random Noise Code）</strong>模二相加。以经典的 GPS L1 C/A 码为例，它是由两路 10 级线性反馈移位寄存器（LFSR）生成的{' '}
            <MathInline tex="L = 2^{10}-1 = 1023\ \text{chips}" /> Gold 码，码率{' '}
            <MathInline tex="f_c = 1.023\ \text{Mcps}" />，周期 1 ms，单个码片在空间中的物理长度约为{' '}
            <MathInline tex="c / f_c \approx 293.05\ \text{m}" />。
          </p>

          <p>
            接收机内部生成与目标卫星编号一致的本地复现 PRN 码，并不断滑动码相位偏移 <MathInline tex="\tau" /> 计算循环相关函数：
          </p>

          <MathBlock
            equationNumber="4.1"
            tex="R_{xy}(\tau) = \frac{1}{L}\sum_{n=0}^{L-1} x[n] \cdot y\bigl[(n - \tau)\bmod L\bigr]"
            caption="Gold 码具有近似冲激的自相关峰（τ=0 时 R=1，|τ|≥1 chip 时跌落至极低旁瓣）与极低异码互相关，使 GPS、BDS-3、Galileo 得以采用码分多址（CDMA）共享同一中心频点而互不淹没。"
          />

          <p>
            码跟踪环（DLL, Delay Lock Loop）利用超前（Early）、即时（Prompt）、滞后（Late）三个相关器保持{' '}
            <MathInline tex="E - L = 0" /> 来锁定相关峰顶点，从而获得约 <MathInline tex="0.1\% \sim 1\%" /> 码片（分米至米级）的码伪距精度。但当建筑物反射的
            <strong className="text-slate-100">多径信号（Multipath）</strong>滞后到达并与直射信号叠加时，复合相关峰将发生不对称畸变，将 Early-Late 鉴相零点拉偏数十米。
          </p>

          <EngineeringCallout title="频谱兼容设计：为什么现代 GNSS 纷纷采用 BOC 裂谱调制？">
            传统 GPS L1 C/A 采用 <strong className="text-slate-100">BPSK(1)</strong>，功率谱主瓣集中在{' '}
            <MathInline tex="1575.42\ \text{MHz}" /> 中心；而新一代 GPS L1C、BDS-3 B1C 与 Galileo E1 在同一中心频点引入了
            <strong className="text-slate-100">二进制偏移载波（BOC, Binary Offset Carrier）</strong>调制（如{' '}
            <MathInline tex="\text{BOC}(1,1)" />），利用方波副载波将主瓣能量对称分裂至中心频率两侧 <MathInline tex="\pm 1.023\ \text{MHz}" /> 处，不仅实现了与旧 C/A 信号的频谱隔离，还因更高频能量分布提供了更陡峭的相关峰与更强抗多径能力。相较之下，传统 GLONASS G1 采用
            <strong className="text-slate-100">频分多址（FDMA）</strong>，按频率通道号{' '}
            <MathInline tex="k\in[-7,+6]" /> 分配 <MathInline tex="1602 + 0.5625k\ \text{MHz}" />，硬件滤波器通道偏差（IFB）更复杂，因此新一代 GLONASS-K/K2 亦正全面向 CDMA 演进。
          </EngineeringCallout>

          <p>
            除码伪距外，接收机锁相环（PLL）还能直接跟踪高频正弦载波本身，形成
            <strong className="text-slate-100">载波相位观测量（Carrier Phase, <MathInline tex="\Phi" />）</strong>。由于 L1 载波波长仅{' '}
            <MathInline tex="\lambda_{L1} = c / 1575.42\ \text{MHz} \approx 19.03\ \text{cm}" />，1% 周的相位测量噪声即可达到{' '}
            <strong className="text-emerald-300">~2 mm 级精度</strong>；其唯一难题在于锁定瞬间接收机只知道不足一周的小数相位，无法直接数出卫星到天线之间完整的整数周期数——即第 6 章将深入解算的
            <strong className="text-slate-100">整周模糊度（Integer Ambiguity, <MathInline tex="N" />）</strong>。
          </p>
        </div>

        <Lab04PrnSpectrum />
      </article>

      {/* ==================== CHAPTER 05 ==================== */}
      <article aria-labelledby="ch-5-errors">
        <SectionHeader
          id="ch-5-errors"
          chapterNumber="05"
          englishTag="Relativity, Ionosphere, Troposphere & Error Budget"
          title="误差源与物理修正：相对论频偏、大气延迟与 UERE"
          lead="如果忽略爱因斯坦的相对论效应，GNSS 将在短短几小时内偏离数公里而彻底失效；而穿越电离层与对流层的电磁波折射，则决定了单频消费级手机与双频测绘接收机之间的精度鸿沟。"
        />

        <div className="space-y-4 text-sm leading-7 text-slate-300 sm:text-[15px]">
          <h3 className="pt-2 text-base font-semibold text-slate-100">5.1 狭义与广义相对论频偏（+38.6 μs/天）</h3>
          <p>
            GNSS 是广义与狭义相对论在日常民用工程中最直接的验证场景。以 GPS 轨道为例，卫星同时受到两种方向相反的相对论时间效应影响：
          </p>
          <ul className="list-disc space-y-1.5 pl-5 text-slate-300">
            <li>
              <strong className="text-sky-300">狭义相对论（时间膨胀）</strong>：卫星以{' '}
              <MathInline tex="v \approx 3.87\ \text{km/s}" /> 高速绕地运动，导致星载原子钟相对地面钟每日变慢约{' '}
              <MathInline tex="-7.2\ \mu\text{s}" />。
            </li>
            <li>
              <strong className="text-amber-300">广义相对论（引力蓝移）</strong>：卫星处于距地表 2 万公里以上的弱引力势区域，时间流逝比地表更快，导致星钟每日变快约{' '}
              <MathInline tex="+45.7\ \mu\text{s}" />。
            </li>
          </ul>

          <MathBlock
            equationNumber="5.1"
            tex="\frac{\Delta f_{\text{rel}}}{f_0} = \underbrace{-\frac{v^2}{2c^2}}_{\text{狭义}\ \approx -7.2\ \mu\text{s/天}} + \underbrace{\frac{\mu}{c^2}\left(\frac{1}{R_E} - \frac{1}{a}\right)}_{\text{广义}\ \approx +45.7\ \mu\text{s/天}} \approx +4.465 \times 10^{-10}\ \ (\approx +38.6\ \mu\text{s/天})"
            caption="若不在卫星发射前将标称 10.23 MHz 原子钟频率预先下调至 10.22999999543 MHz，每日 +38.6 μs 的净时间漂移将累积高达 ~11.57 km 的测距误差。此外，接收机还需实时施加由轨道偏心率 e 引起的周期性相对论改正 Δt_rel = F·e·√a·sin(E_k)。"
          />

          <h3 className="pt-2 text-base font-semibold text-slate-100">5.2 电离层色散与双频无电离层组合</h3>
          <p>
            距地面 60–1000 km 的电离层富含自由电子，对微波呈现<strong className="text-slate-100">色散特性</strong>：码伪距信号经历群延迟（变慢），载波相位经历等量超前（变快），一阶延迟量严格反比于频率平方：
          </p>

          <MathBlock
            equationNumber="5.2"
            tex="I_f = \frac{40.3 \cdot \text{STEC}}{f^2}, \qquad P_{\text{IF}} = \frac{f_1^2 P_1 - f_2^2 P_2}{f_1^2 - f_2^2}, \qquad \gamma_{\text{IF}} = \frac{\sqrt{f_1^4 + f_2^4}}{f_1^2 - f_2^2}"
            caption="利用两个不同频率（如 L1 = 1575.42 MHz 与 L5 = 1176.45 MHz）构造无电离层线性组合 P_IF，可将占比 99.9% 以上的一阶电离层延迟精确清零；但其工程代价是热噪声与多径误差会被放大 γ_IF ≈ 2.59 倍（L1+L2 组合约为 2.98 倍）。"
          />

          <h3 className="pt-2 text-base font-semibold text-slate-100">5.3 对流层延迟与总误差预算（UERE）</h3>
          <p>
            对流层属于中性非色散大气，无法用双频组合消除，其天顶方向干分量（ZHD）约 2.3 m 可由 Saastamoinen 等气压模型精确改正至厘米级，而随水汽剧烈变化的湿分量（ZWD ≈ 0.1–0.4 m）则是主要残差来源，且在低仰角时经斜路径映射函数{' '}
            <MathInline tex="M(El) \approx 1 / \sin El" /> 急剧放大。将各独立误差源按均方根（RSS）合成，即得总等效用户测距误差：
          </p>

          <MathBlock
            equationNumber="5.3"
            tex="\text{UERE} = \sqrt{\sigma_{\text{eph}}^2 + \sigma_{\text{clk}}^2 + \sigma_{\text{rel}}^2 + \sigma_{\text{iono}}^2 + \sigma_{\text{trop}}^2 + \sigma_{\text{mp}}^2 + \sigma_{\text{noise}}^2}"
          />
        </div>

        <Lab05ErrorBudget />

        <div className="mt-8 space-y-4 text-sm leading-7 text-slate-300 sm:text-[15px]">
          <h3 className="pt-2 text-base font-semibold text-slate-100">
            5.4 端到端精度耦合与瓶颈诊断：DOP × UERE 与第 6 章的精度分界
          </h3>
          <p>
            单独讨论第 2 章的空间几何（DOP）或第 5 章的等效测距误差（UERE），都不足以回答工程现场的核心问题：<strong className="text-slate-100">当前接收机究竟能达到多少米定位精度，瓶颈又卡在哪里？</strong>
            只有将两者在定位误差传递模型中相乘，才能得到真实的端到端三维与水平精度界：
          </p>

          <MathBlock
            equationNumber="5.4"
            tex="\sigma_{\text{H}} = \text{HDOP}\cdot\text{UERE},\qquad \sigma_{\text{V}} = \text{VDOP}\cdot\text{UERE},\qquad \sigma_{3\text{D}} = \text{PDOP}\cdot\text{UERE}"
            caption="空间几何与物理测距误差的端到端耦合模型（水平 95% 置信半径 H95 ≈ 1.7308 · σ_H，垂直 95% 置信界 V95 ≈ 1.9600 · σ_V，三维 95% 球半径 P95 ≈ 1.6140 · σ_3D）。"
          />

          <p>
            借助标准化优势比{' '}
            <MathInline tex="(\text{PDOP}/2.0) \big/ (\text{UERE}/2.0\ \text{m})" />
            ，可以定量诊断当前定位误差究竟由<strong className="text-sky-300">空间几何构型主导</strong>（如城市东西向峡谷遮挡、天顶聚簇或高截止角导致少星/奇异），还是由
            <strong className="text-amber-300">伪距误差源主导</strong>（如电离层磁暴单频延迟、强多径反射或未修正相对论钟漂）。即使全部大气与几何优化到位，标准单点定位（SPP）的码伪距测量仍存在约{' '}
            <strong className="text-slate-100">1.5–3 m</strong>{' '}
            的物理天花板——这正是第 6 章引入 <strong className="text-emerald-300">DGNSS / RTK / PPP</strong> 差分与载波相位技术的根本动因。
          </p>
        </div>

        <Lab05bPositionAccuracy />
      </article>

      {/* ==================== CHAPTER 06 ==================== */}
      <article aria-labelledby="ch-6-rtk-ppp">
        <SectionHeader
          id="ch-6-rtk-ppp"
          chapterNumber="06"
          englishTag="DGNSS, Carrier-Phase Double Difference (RTK) & PPP"
          title="高精度定位进阶：差分 GNSS、RTK 整周模糊度与 PPP"
          lead="从米级单点定位跃迁至测绘与自动驾驶所需的 1–2 cm 精度，关键在于两项工程突破：利用站星双差抵消共模系统误差，以及利用毫米级载波相位并成功固定整周模糊度。"
        />

        <div className="space-y-4 text-sm leading-7 text-slate-300 sm:text-[15px]">
          <p>
            在标准单点定位（SPP）中，星历误差、星钟误差与大气残差令精度停留在米级。如果在距离用户数公里至二十余公里的已知精确坐标点布设一台
            <strong className="text-slate-100">参考基准站（Base Station）</strong>，由于两站到同一卫星的电磁波穿过几乎相同的大气柱，大部分系统误差具有极强的空间相关性。仅差分伪距即构成
            <strong className="text-slate-100">码差分定位（DGNSS）</strong>，可将精度推进至亚米级（0.3–1.5 m）。
          </p>

          <p>
            为了进一步突破至厘米级，<strong className="text-slate-100">实时动态载波相位差分（RTK, Real-Time Kinematic）</strong>对基站（<MathInline tex="b" />）与流动站（<MathInline tex="r" />）同步观测的两颗卫星（<MathInline tex="j, k" />）做
            <strong className="text-slate-100">站间-星间双差（Double Difference, <MathInline tex="\nabla\Delta" />）</strong>：站间单差消除卫星钟差，再做星间差分同时消除接收机钟差，得到极为纯净的双差载波相位方程：
          </p>

          <MathBlock
            equationNumber="6.1"
            tex="\nabla\Delta \Phi_{rb}^{jk} = \nabla\Delta \rho_{rb}^{jk} + \lambda \cdot \nabla\Delta N_{rb}^{jk} - \nabla\Delta I_{rb}^{jk} + \nabla\Delta T_{rb}^{jk} + \nabla\Delta \varepsilon_\Phi"
            caption="双差载波相位观测方程。在短基线（≤ 15–20 km）下，双差大气残余 ∇ΔI、∇ΔT 缩小至毫米/厘米级，载波噪声 ∇Δε_Φ 仅数毫米，核心挑战转化为求解整数未知数 ∇ΔN。"
          />

          <p>
            RTK 解算分为三个标志性阶段：首先将整周模糊度视为连续实数，通过卡尔曼滤波求得
            <strong className="text-amber-300">浮点解（Float Solution）</strong>及协方差阵（精度约分米级）；随后利用{' '}
            <strong className="text-slate-100">LAMBDA（最小二乘模糊度降相关平差）</strong>将高度相关的拉长搜索椭球变换近似正交，在离散整数格点上搜索马氏距离最小的最优整数候选{' '}
            <MathInline tex="\mathbf{n}_1" /> 与次优候选 <MathInline tex="\mathbf{n}_2" />；当检验比值{' '}
            <MathInline tex="\text{Ratio} = R(\mathbf{n}_2) / R(\mathbf{n}_1) \ge 3.0" /> 时判定整数解唯一可靠，锁定进入
            <strong className="text-emerald-300">固定解（Fix Solution）</strong>，定位误差瞬间跃迁至{' '}
            <MathInline tex="1\sim 2\ \text{cm}" />。
          </p>

          <EngineeringCallout title="RTK vs PPP（精密单点定位）：工程选型如何权衡？">
            当基线拉长至 50 km 以上时，基站与流动站上方大气空间相关性瓦解，残余双差电离层/对流层误差逼近半个载波波长（~9.5 cm），导致浮点解偏置、难以通过 Ratio 检验，这正是单基站 RTK 的物理作业半径上限（CORS 网络 RTK 则通过多基站内插建模扩展覆盖）。而在远海、沙漠等无基站区域，
            <strong className="text-slate-100">精密单点定位（PPP, Precise Point Positioning）</strong>直接接收全球播发的高精度精密轨道与钟差（如 IGS 产品、北斗 BDS-3 PPP-B2b、Galileo HAS），单机即可实现全球 2–5 cm 精度，代价是需要 15–30 分钟初始化收敛（融合区域大气改正的 PPP-RTK 正在将收敛缩至 1 分钟内）。
          </EngineeringCallout>

          {/* 四种定位模式综合工程对比表 */}
          <div className="my-6 overflow-hidden rounded-xl border border-slate-800 bg-[#0B1222]">
            <div className="border-b border-slate-800 px-4 py-2.5 text-xs font-semibold text-slate-200">
              表 6.1：SPP / DGNSS / RTK / PPP 四种主流定位体制工程对比
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[740px] text-left text-xs">
                <thead className="bg-[#111B30] text-slate-300">
                  <tr>
                    <th className="px-3.5 py-2.5">定位体制</th>
                    <th className="px-3.5 py-2.5">核心观测量</th>
                    <th className="px-3.5 py-2.5">典型精度</th>
                    <th className="px-3.5 py-2.5">收敛耗时</th>
                    <th className="px-3.5 py-2.5">外部基础设施依赖</th>
                    <th className="px-3.5 py-2.5">典型应用场景</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/80 text-slate-300">
                  {POSITIONING_MODE_COMPARISON.map((row) => (
                    <tr key={row.mode} className="hover:bg-slate-800/30">
                      <td className="px-3.5 py-3">
                        <div className="font-mono-num font-bold text-sky-300">{row.mode}</div>
                        <div className="text-[11px] text-slate-400">{row.fullName}</div>
                      </td>
                      <td className="px-3.5 py-3">{row.observable}</td>
                      <td className="font-mono-num px-3.5 py-3 font-semibold text-emerald-300 whitespace-nowrap">
                        {row.accuracy}
                      </td>
                      <td className="px-3.5 py-3 whitespace-nowrap">{row.convergence}</td>
                      <td className="px-3.5 py-3">{row.infrastructure}</td>
                      <td className="px-3.5 py-3 text-slate-400">{row.applications}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>

        <Lab06RtkConvergence />
      </article>

      {/* ==================== APPENDIX / REFERENCE ==================== */}
      <footer
        id="appendix-reference"
        className="mt-16 scroll-mt-20 border-t border-slate-800 pt-10 pb-16 text-xs text-slate-400"
      >
        <h2 className="text-base font-semibold text-slate-200">附录：全站仿真物理常数与 ICD 参考标准</h2>
        <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="rounded-xl border border-slate-800 bg-[#0B1222] p-4">
            <div className="mb-2 font-semibold text-slate-200">WGS-84 与仿真引擎基准常数（src/sim/constants.ts）</div>
            <ul className="font-mono-num space-y-1.5 text-[11px] text-slate-300">
              <li>真空光速 c = {SPEED_OF_LIGHT.toLocaleString('en-US')} m/s</li>
              <li>地球引力常数 μ = GM = {MU_EARTH.toExponential(6)} m³/s²</li>
              <li>WGS-84 赤道半径 R_E = {EARTH_RADIUS_M.toLocaleString('en-US')} m</li>
              <li>地球自转角速度 ω_e = {EARTH_ROTATION_RATE.toExponential(10)} rad/s</li>
              <li>全站运行模式：100% 离线确定性解析仿真（零外部网络请求）</li>
            </ul>
          </div>
          <div className="rounded-xl border border-slate-800 bg-[#0B1222] p-4">
            <div className="mb-2 font-semibold text-slate-200">接口控制文件（ICD）与经典文献参考</div>
            <ul className="space-y-1.5 text-[11px] text-slate-400">
              {REFERENCE_STANDARDS.map((ref) => (
                <li key={ref.code}>
                  <span className="font-mono-num font-semibold text-sky-300">{ref.code}</span> — {ref.title}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </footer>
    </>
  );
}
