import { Suspense, lazy } from 'react';
import { CONSTELLATION_COMPARISON } from '../data/constellations';
import { EngineeringCallout } from '../components/common/Controls';
import { MathBlock, MathInline } from '../components/common/MathFormula';
import { Lab01Trilateration } from '../components/labs/Lab01Trilateration';
import { Lab02DopCalculator } from '../components/labs/Lab02DopCalculator';
import { SectionHeader } from '../components/layout/Navigation';

const LazyLab03OrbitGlobe = lazy(() => import('../components/labs/Lab03OrbitGlobe'));

export function ChaptersPart1() {
  return (
    <>
      {/* ==================== CHAPTER 01 ==================== */}
      <article aria-labelledby="ch-1-trilateration">
        <SectionHeader
          id="ch-1-trilateration"
          chapterNumber="01"
          englishTag="Pseudorange Observation & Gauss-Newton Estimation"
          title="定位数学原理：伪距观测方程、接收机钟差与迭代解算"
          lead="全球导航卫星系统（GNSS, Global Navigation Satellite System）定位并非依赖角度交会的「三角定位」，而是基于电磁波传播时间测距的「三边测量」与非线性最小二乘参数估计。"
        />

        <div className="space-y-4 text-sm leading-7 text-slate-300 sm:text-[15px]">
          <p>
            大众科普常将卫星定位误称为「三角定位（Triangulation）」，但在大地测量学与导航工程中，三角测量指通过测量方位角/仰角确定目标位置；而
            GNSS 接收机核心测量的是卫星到天线之间的距离，本质上属于
            <strong className="text-slate-100">三边测量（Trilateration）</strong>
            ——更准确地说是包含未知时间偏置的<strong className="text-slate-100">伪距多边交会（Pseudorange Multilateration）</strong>。
          </p>

          <p>
            卫星搭载稳定性达 <MathInline tex="10^{-13}\sim 10^{-14}" /> 量级的星载原子钟（铷钟/铯钟/氢脉泽），而用户端手机或手持接收机使用的是低成本石英晶振，与系统时间基准之间必然存在未知的
            <strong className="text-slate-100">接收机钟差（Receiver Clock Bias, <MathInline tex="\delta t_r" />）</strong>。
            由于光速 <MathInline tex="c = 299\,792\,458\ \text{m/s}" /> 极大，即便仅有 <MathInline tex="1\ \mu\text{s}" /> 的时间同步误差，也会导致约{' '}
            <MathInline tex="300\ \text{m}" /> 的测距偏差。因此接收机实际测得的并非真实几何距离 <MathInline tex="\rho_i" />，而是带有公共钟差项的
            <strong className="text-slate-100">伪距（Pseudorange, <MathInline tex="P_i" />）</strong>：
          </p>

          <MathBlock
            equationNumber="1.1"
            tex="P_i = \underbrace{\sqrt{(X_i - x)^2 + (Y_i - y)^2 + (Z_i - z)^2}}_{\rho_i\ (\text{真实几何距离})} + c \cdot \delta t_r + \varepsilon_i"
            caption="第 i 颗卫星的伪距观测方程。其中 (Xᵢ, Yᵢ, Zᵢ) 为广播星历推算的卫星地心地固坐标 (ECEF)，(x, y, z) 为用户未知坐标，b = c·δtᵣ 为等效钟差距离，εᵢ 为大气与噪声残差。"
          />

          <EngineeringCallout title="为什么三维定位必须至少锁定 4 颗卫星？">
            未知状态向量 <MathInline tex="\mathbf{x} = [x,\ y,\ z,\ c\delta t_r]^T" /> 包含 3 个空间坐标分量与 1 个公共接收机钟差分量，共{' '}
            <strong className="text-slate-100">4 个独立未知数</strong>。在几何上，3 颗已知真距的卫星球面交会可定出空间位置，但引入未知钟差后所有测距球面会同时膨胀或收缩{' '}
            <MathInline tex="c\delta t_r" />，必须依靠第 4 颗卫星提供第 4 个方程，将接收机钟差作为待估参数一并解出——这也使 GNSS 接收机天然成为一台纳秒级精密授时仪。
          </EngineeringCallout>

          <p>
            方程 (1.1) 关于空间坐标是非线性的。实际接收机在初始近似位置 <MathInline tex="\mathbf{x}^{(k)}" /> 处做一阶泰勒展开线性化，令第{' '}
            <MathInline tex="i" /> 颗卫星的近似距离为 <MathInline tex="\hat{\rho}_i^{(k)}" />、观测残差为{' '}
            <MathInline tex="\Delta P_i^{(k)} = P_i - (\hat{\rho}_i^{(k)} + \hat{b}^{(k)})" />，构造雅可比设计矩阵{' '}
            <MathInline tex="\mathbf{H}" /> 后采用<strong className="text-slate-100">高斯-牛顿（Gauss-Newton）非线性最小二乘迭代</strong>更新状态：
          </p>

          <MathBlock
            equationNumber="1.2"
            tex="\mathbf{H}_i = \begin{bmatrix} \dfrac{x^{(k)} - X_i}{\hat{\rho}_i^{(k)}} & \dfrac{y^{(k)} - Y_i}{\hat{\rho}_i^{(k)}} & \dfrac{z^{(k)} - Z_i}{\hat{\rho}_i^{(k)}} & 1 \end{bmatrix}, \qquad \Delta\mathbf{x}^{(k)} = (\mathbf{H}^T \mathbf{H})^{-1} \mathbf{H}^T \Delta\mathbf{P}^{(k)}"
            caption="非线性最小二乘正规方程。由于卫星距地表约 20,000 km 尺度远大于地表初值偏差，即使初始猜测直接设在地心 (0,0,0) 或偏离 2000 km，通常仅需 4–6 次迭代即可收敛至亚毫米级。"
          />

          <p>
            为了在二维平面直观呈现伪距圆分离与钟差解算过程，下方 <strong className="text-sky-300">LAB 01</strong> 采用二维类比（求解未知向量{' '}
            <MathInline tex="[x, y, c\delta t_r]^T" />，至少需要 3 颗不共线卫星），底层严格执行高斯-牛顿迭代并在「2000 km 初值偏差」预设中完整演示轨道尺度的二次收敛。
          </p>
        </div>

        <Lab01Trilateration />
      </article>

      {/* ==================== CHAPTER 02 ==================== */}
      <article aria-labelledby="ch-2-dop">
        <SectionHeader
          id="ch-2-dop"
          chapterNumber="02"
          englishTag="Satellite Geometry & Dilution of Precision (DOP)"
          title="空间几何与精度评估：设计矩阵 H 与 DOP 指标"
          lead="即便每颗卫星的测距精度完全相同，卫星在天空中的空间分布构型也会将测距误差成倍放大。精度衰减因子（DOP）正是将测距误差映射为三维定位误差的几何放大倍数。"
        />

        <div className="space-y-4 text-sm leading-7 text-slate-300 sm:text-[15px]">
          <p>
            为了区分水平精度与高程精度，工程上通常将设计矩阵转换至测站局部
            <strong className="text-slate-100">东北天坐标系（ENU, East-North-Up）</strong>。若第 <MathInline tex="i" /> 颗可见卫星的方位角为{' '}
            <MathInline tex="Az_i" />（正北为 0° 顺时针递增）、仰角为 <MathInline tex="El_i" />，则测站指向卫星的单位视线矢量（Line-of-Sight Unit Vector）为：
          </p>

          <MathBlock
            equationNumber="2.1"
            tex="\mathbf{u}_i = \begin{bmatrix} \sin Az_i \cos El_i & \cos Az_i \cos El_i & \sin El_i \end{bmatrix}, \qquad \mathbf{H} = \begin{bmatrix} -\mathbf{u}_1 & 1 \\ \vdots & \vdots \\ -\mathbf{u}_N & 1 \end{bmatrix}"
          />

          <p>
            假设各颗卫星的伪距测量误差相互独立且具有相同标准差——即
            <strong className="text-slate-100">等效用户测距误差（UERE, User Equivalent Range Error）</strong>
            ，则最小二乘估计量的协方差矩阵为 <MathInline tex="\operatorname{Cov}(\hat{\mathbf{x}}) = \text{UERE}^2 \cdot \mathbf{Q}" />，其中{' '}
            <MathInline tex="4\times 4" /> <strong className="text-slate-100">协因数矩阵（Cofactor Matrix）</strong>定义为{' '}
            <MathInline tex="\mathbf{Q} = (\mathbf{H}^T \mathbf{H})^{-1}" />。对角元素直接给出五类
            <strong className="text-slate-100">精度衰减因子（DOP, Dilution of Precision）</strong>：
          </p>

          <MathBlock
            equationNumber="2.2"
            tex="\begin{aligned} \text{HDOP} &= \sqrt{q_{EE} + q_{NN}}, & \text{VDOP} &= \sqrt{q_{UU}}, & \text{TDOP} &= \sqrt{q_{tt}} \\ \text{PDOP} &= \sqrt{\text{HDOP}^2 + \text{VDOP}^2}, & \text{GDOP} &= \sqrt{\text{PDOP}^2 + \text{TDOP}^2}, & \sigma_{\text{pos}} &= \text{DOP} \cdot \text{UERE} \end{aligned}"
            caption="各类 DOP 之间的精确平方和恒等关系。测绘作业通常要求 PDOP < 4，高精度放样常设截止高度角 10°–15° 以在低 DOP 与低大气/多径误差间取得平衡。"
          />

          <EngineeringCallout title="为什么高程误差 (VDOP) 总是显著大于水平误差 (HDOP)？" tone="warning">
            在水平方向（东/北），卫星可分布于测站四周完整的 <MathInline tex="360^\circ" /> 方位角，几何约束对称均衡；但在垂直方向（天顶/地心），地球实体遮挡了地平线以下的整个下半球，所有可见卫星只能位于测站上方（<MathInline tex="El > 0^\circ" />），缺乏来自脚下的反方向距离约束，且天顶分量与接收机钟差列（全 1 列）高度正相关，导致{' '}
            <MathInline tex="\text{VDOP}" /> 通常为 <MathInline tex="\text{HDOP}" /> 的 <strong className="text-amber-200">1.4 – 2.0 倍</strong>。
            此外，四星构型的 <MathInline tex="\text{GDOP}" /> 反比于四颗卫星单位矢量末端所张成的四面体体积——因此「1 颗正天顶 + 3 颗 120° 均布低仰角」构成四星理论最优几何。
          </EngineeringCallout>
        </div>

        <Lab02DopCalculator />
      </article>

      {/* ==================== CHAPTER 03 ==================== */}
      <article aria-labelledby="ch-3-constellations">
        <SectionHeader
          id="ch-3-constellations"
          chapterNumber="03"
          englishTag="Global Constellations: GPS · BDS-3 · GLONASS · Galileo"
          title="四大全球星座深度对比：轨道构型、坐标与时间基准"
          lead="现代 GNSS 接收机已进入四系统多频联合解算时代。不同国家/地区的地缘覆盖需求，直接塑造了四大星座截然不同的轨道高度、倾角、混合构型及空间时间基准。"
        />

        <div className="space-y-4 text-sm leading-7 text-slate-300 sm:text-[15px]">
          <p>
            根据开普勒第三定律，卫星绕地圆轨道周期严格由半长轴 <MathInline tex="a" /> 与地球引力常数{' '}
            <MathInline tex="\mu = GM = 3.986005\times 10^{14}\ \text{m}^3/\text{s}^2" /> 决定：
          </p>

          <MathBlock
            equationNumber="3.1"
            tex="T = 2\pi\sqrt{\frac{a^3}{\mu}}, \qquad \omega_s = \sqrt{\frac{\mu}{a^3}}"
            caption="GPS 轨道半长轴约 26,560 km，周期精确为半个恒星日（11 h 58 m），每天绕地两圈且星下点每日提前约 4 分钟复现；北斗 IGSO 与 GEO 位于 42,164 km 地球同步轨道，周期精确等于 1 个恒星日（23 h 56 m）。"
          />

          <p>
            四大系统中，最值得测绘与航天工程师关注的两项构型设计分别是：
          </p>
          <ul className="list-disc space-y-2 pl-5 text-slate-300">
            <li>
              <strong className="text-amber-300">中国北斗三号（BDS-3）混合星座</strong>：除 24 颗全球覆盖的{' '}
              <strong className="text-slate-100">中地球轨道（MEO）</strong>卫星外，独创性地部署了 3 颗{' '}
              <strong className="text-slate-100">倾斜地球同步轨道（IGSO, 倾角 55°）</strong>与 3 颗{' '}
              <strong className="text-slate-100">地球静止轨道（GEO, 定点 80°E / 110.5°E / 140°E）</strong>。IGSO 卫星因轨道周期等于地球自转周期，在地球固连坐标系（ECEF）中于亚太 118°E 上空反复划出对称的「8 字形」星下点轨迹，使中国及周边地区常年额外多出 4–6 颗高仰角可见星，大幅改善城市峡谷的遮挡定位能力。
            </li>
            <li>
              <strong className="text-rose-300">俄罗斯 GLONASS 大倾角设计</strong>：将轨道倾角提升至{' '}
              <MathInline tex="64.8^\circ" />（GPS 与 BDS 为 <MathInline tex="55^\circ" />），虽然略微降低了赤道区过顶密度，却让北极圈及西伯利亚等高纬度区域的卫星仰角分布显著优于 GPS。
            </li>
          </ul>

          {/* 四大星座核心参数对比表 */}
          <div className="my-6 overflow-hidden rounded-xl border border-slate-800 bg-[#0B1222]">
            <div className="border-b border-slate-800 px-4 py-2.5 text-xs font-semibold text-slate-200">
              表 3.1：四大全球导航卫星系统（GNSS）核心工程基准对比
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[780px] text-left text-xs">
                <thead className="bg-[#111B30] text-slate-300">
                  <tr>
                    <th className="px-3.5 py-2.5">系统</th>
                    <th className="px-3.5 py-2.5">标称星座构型</th>
                    <th className="px-3.5 py-2.5">轨道高度 / 周期</th>
                    <th className="px-3.5 py-2.5">倾角</th>
                    <th className="px-3.5 py-2.5">空间坐标基准</th>
                    <th className="px-3.5 py-2.5">时间基准与闰秒</th>
                    <th className="px-3.5 py-2.5">主力民用频点</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/80 text-slate-300">
                  {CONSTELLATION_COMPARISON.map((row) => (
                    <tr key={row.id} className="hover:bg-slate-800/30">
                      <td className="px-3.5 py-3 font-semibold whitespace-nowrap">
                        <span className="inline-flex items-center gap-2">
                          <span
                            className="font-mono-num inline-flex h-5 w-5 items-center justify-center rounded text-[11px] font-bold text-[#070B14]"
                            style={{ backgroundColor: row.color }}
                          >
                            {row.badge}
                          </span>
                          <span style={{ color: row.color }}>{row.name}</span>
                        </span>
                      </td>
                      <td className="px-3.5 py-3">
                        <div className="font-medium text-slate-200">{row.nominalSats}</div>
                        <div className="text-[11px] text-slate-400">{row.orbitConfig}</div>
                      </td>
                      <td className="font-mono-num px-3.5 py-3">
                        <div>{row.altitudeKm}</div>
                        <div className="text-[11px] text-slate-400">{row.period}</div>
                      </td>
                      <td className="font-mono-num px-3.5 py-3 whitespace-nowrap">{row.inclination}</td>
                      <td className="font-mono-num px-3.5 py-3 whitespace-nowrap text-slate-200">
                        {row.coordinateFrame}
                      </td>
                      <td className="px-3.5 py-3">
                        <div className="font-mono-num text-slate-200">{row.timeSystem}</div>
                        <div className="text-[11px] text-slate-400">{row.leapSecondPolicy}</div>
                      </td>
                      <td className="font-mono-num px-3.5 py-3 text-[11px] text-slate-300">
                        {row.civilFrequencies}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <p>
            在多系统联合解算中，四大坐标基准（WGS-84、CGCS2000、PZ-90.11、GTRF）均与国际地球参考框架（ITRF）对齐至数厘米以内，标准单点定位时可直接统一；但不同系统间存在纳秒级
            <strong className="text-slate-100">系统间时间偏差（ISB, Inter-System Bias）</strong>，每多引入一个星座参与解算，状态向量就需要增加 1 个待估系统时间偏移未知数（或从导航电文播发的 GGTO/BGTO 参数改正）。
          </p>
        </div>

        <Suspense
          fallback={
            <div className="my-8 flex h-[480px] items-center justify-center rounded-2xl border border-slate-800 bg-[#0F172A] text-sm text-slate-400">
              正在加载 Three.js 3D 轨道地球仪引擎...
            </div>
          }
        >
          <LazyLab03OrbitGlobe />
        </Suspense>
      </article>
    </>
  );
}
