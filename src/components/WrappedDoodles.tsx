import type { PersonalityId } from '../lib/wrapped';

interface DoodleProps {
  className?: string;
}

export function FloatingKettlebell({
  value,
  label,
  delayClass = '',
}: {
  value: string;
  label: string;
  delayClass?: string;
}) {
  return (
    <div className={`wrapped-kettlebell ${delayClass}`}>
      <svg
        viewBox="0 0 120 132"
        className="wrapped-kettlebell-svg"
        aria-hidden="true"
      >
        {/* Kettlebell handle */}
        <path
          d="M39 46 C39 20, 81 20, 81 46"
          fill="none"
          stroke="currentColor"
          strokeWidth="6.5"
          strokeLinecap="round"
        />
        {/* Kettlebell bell */}
        <path
          d="M27 52 C20 62, 16 82, 22 103 C26 116, 38 122, 60 122 C82 122, 94 116, 98 103 C104 82, 100 62, 93 52 C88 45, 76 42, 60 42 C44 42, 32 45, 27 52 Z"
          className="wrapped-kettlebell-body"
          strokeWidth="2.5"
        />
        {/* Subtle highlight arc */}
        <path
          d="M33 61 C29 70, 28 80, 30 90"
          fill="none"
          stroke="currentColor"
          strokeOpacity="0.28"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </svg>
      <div className="wrapped-kettlebell-content">
        <span className="wrapped-kettlebell-val is-tabular">{value}</span>
        <span className="wrapped-kettlebell-lbl">{label}</span>
      </div>
    </div>
  );
}

export function PersonalityDoodle({
  personalityId,
}: {
  personalityId: PersonalityId;
}) {
  switch (personalityId) {
    case 'streaker':
      return <StreakerDoodle />;
    case 'weekend_warrior':
      return <WeekendWarriorDoodle />;
    case 'weekday_grinder':
      return <WeekdayGrinderDoodle />;
    case 'metronome':
      return <MetronomeDoodle />;
    case 'comeback_kid':
      return <ComebackKidDoodle />;
    case 'wave_rider':
      return <WaveRiderDoodle />;
    case 'late_bloomer':
      return <LateBloomerDoodle />;
    case 'lone_wolf':
      return <LoneWolfDoodle />;
    case 'just_getting_started':
      return <GettingStartedDoodle />;
    case 'all_rounder':
      return <AllRounderDoodle />;
  }
}

export function AwardDoodle({ awardId }: { awardId: string }) {
  switch (awardId) {
    case 'most_ripped':
      return <MostRippedDoodle />;
    case 'most_consistent':
      return <MetronomeDoodle />;
    case 'best_comeback':
      return <ComebackKidDoodle />;
    case 'bold_aim':
      return <BoldAimDoodle />;
    case 'early_finisher':
      return <EarlyFinisherDoodle />;
    case 'solo_adventurer':
      return <SoloAdventurerDoodle />;
    case 'goal_crusher':
      return <GoalCrusherDoodle />;
    case 'track_star':
      return <TrackStarDoodle />;
    case 'on_the_rise':
      return <OnTheRiseDoodle />;
    case 'weekend_champion':
      return <WeekendChampionDoodle />;
    case 'favorite_bestie':
      return <FavoriteBestieDoodle />;
    case 'master_plan_keeper':
      return <PlanKeeperDoodle />;
    case 'year_rounder':
      return <YearRounderDoodle />;
    case 'special_guest':
      return <SpecialGuestDoodle />;
    case 'real_time_regular':
      return <RealTimeRegularDoodle />;
    case 'line_leader':
      return <LineLeaderDoodle />;
    case 'night_owl':
      return <NightOwlDoodle />;
    case 'rise_and_grind':
      return <RiseAndGrindDoodle />;
    case 'caboose':
      return <CabooseDoodle />;
    case 'weekday_specialist':
    case 'month_mvp':
    default:
      return <CalendarFlipDoodle />;
  }
}

/* Cheeky stick figure running across the bottom holding a trailing towel */
function StreakerDoodle({ className = '' }: DoodleProps) {
  return (
    <div className={`wrapped-doodle-stage is-wide ${className}`}>
      <svg viewBox="0 0 220 96" className="wrapped-doodle-svg" aria-hidden="true">
        <line
          x1="10"
          y1="84"
          x2="210"
          y2="84"
          className="doodle-stroke-muted"
          strokeWidth="1.5"
          strokeDasharray="4 6"
        />
        <g className="doodle-anim-streak-runner">
          {/* Speed lines */}
          <line x1="8" y1="36" x2="28" y2="36" className="doodle-stroke-gold" strokeWidth="2" />
          <line x1="2" y1="48" x2="24" y2="48" className="doodle-stroke-gold" strokeWidth="2" />
          {/* Head */}
          <circle cx="88" cy="24" r="9" className="doodle-stroke" strokeWidth="2.4" fill="none" />
          {/* Body */}
          <line x1="85" y1="33" x2="77" y2="57" className="doodle-stroke" strokeWidth="2.4" />
          {/* Arms + trailing towel */}
          <polyline
            points="83,39 102,35 111,44"
            fill="none"
            className="doodle-stroke"
            strokeWidth="2.2"
          />
          <polyline
            points="83,39 62,36 52,27"
            fill="none"
            className="doodle-stroke"
            strokeWidth="2.2"
          />
          {/* Fluttering towel */}
          <path
            d="M52 27 Q36 22 25 32 Q36 39 51 34 Z"
            className="doodle-fill-gold doodle-anim-flutter"
          />
          {/* Running legs */}
          <polyline
            points="77,57 96,67 104,82"
            fill="none"
            className="doodle-stroke"
            strokeWidth="2.4"
          />
          <polyline
            points="77,57 62,69 48,79"
            fill="none"
            className="doodle-stroke"
            strokeWidth="2.4"
          />
        </g>
      </svg>
    </div>
  );
}

/* Flexing Weekend Warrior figure */
function WeekendWarriorDoodle({ className = '' }: DoodleProps) {
  return (
    <div className={`wrapped-doodle-stage ${className}`}>
      <svg viewBox="0 0 140 105" className="wrapped-doodle-svg" aria-hidden="true">
        <g className="doodle-anim-flex">
          <circle cx="70" cy="26" r="10" className="doodle-stroke" strokeWidth="2.4" fill="none" />
          <line x1="70" y1="36" x2="70" y2="66" className="doodle-stroke" strokeWidth="2.6" />
          <polyline
            points="70,43 44,39 40,22"
            fill="none"
            className="doodle-stroke"
            strokeWidth="2.5"
          />
          <polyline
            points="70,43 96,39 100,22"
            fill="none"
            className="doodle-stroke"
            strokeWidth="2.5"
          />
          {/* Bicep pops */}
          <path d="M35 28 Q30 22 36 16" fill="none" className="doodle-stroke-gold" strokeWidth="2" />
          <path d="M105 28 Q110 22 104 16" fill="none" className="doodle-stroke-gold" strokeWidth="2" />
          <polyline
            points="70,66 56,94"
            fill="none"
            className="doodle-stroke"
            strokeWidth="2.5"
          />
          <polyline
            points="70,66 84,94"
            fill="none"
            className="doodle-stroke"
            strokeWidth="2.5"
          />
        </g>
      </svg>
    </div>
  );
}

/* Smooth ticking Metronome */
function MetronomeDoodle({ className = '' }: DoodleProps) {
  return (
    <div className={`wrapped-doodle-stage ${className}`}>
      <svg viewBox="0 0 140 110" className="wrapped-doodle-svg" aria-hidden="true">
        <polygon
          points="44,96 96,96 80,18 60,18"
          fill="none"
          className="doodle-stroke"
          strokeWidth="2.4"
        />
        <line x1="36" y1="96" x2="104" y2="96" className="doodle-stroke" strokeWidth="2.6" />
        <g className="doodle-anim-pendulum">
          <line x1="70" y1="86" x2="70" y2="24" className="doodle-stroke-gold" strokeWidth="2.6" />
          <circle cx="70" cy="40" r="6" className="doodle-fill-gold" />
        </g>
        <circle cx="70" cy="86" r="4" className="doodle-fill-ink" />
      </svg>
    </div>
  );
}

/* Springing figure launching off a trampoline coil */
function ComebackKidDoodle({ className = '' }: DoodleProps) {
  return (
    <div className={`wrapped-doodle-stage ${className}`}>
      <svg viewBox="0 0 140 112" className="wrapped-doodle-svg" aria-hidden="true">
        {/* Trampoline coil base */}
        <line x1="36" y1="96" x2="104" y2="96" className="doodle-stroke" strokeWidth="2.6" />
        <polyline
          points="48,96 92,89 48,82 92,75"
          fill="none"
          className="doodle-stroke-gold"
          strokeWidth="2"
        />
        {/* Launching figure */}
        <g className="doodle-anim-trampoline">
          <circle cx="70" cy="24" r="9" className="doodle-stroke" strokeWidth="2.4" fill="none" />
          <line x1="70" y1="33" x2="70" y2="56" className="doodle-stroke" strokeWidth="2.4" />
          <polyline
            points="48,26 70,38 92,26"
            fill="none"
            className="doodle-stroke"
            strokeWidth="2.2"
          />
          <polyline
            points="58,72 70,56 82,72"
            fill="none"
            className="doodle-stroke"
            strokeWidth="2.4"
          />
        </g>
      </svg>
    </div>
  );
}

/* Striking a match into a glowing flame for Just Getting Started */
function GettingStartedDoodle({ className = '' }: DoodleProps) {
  return (
    <div className={`wrapped-doodle-stage is-wide ${className}`}>
      <svg
        viewBox="0 0 180 100"
        className="wrapped-doodle-svg"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        {/* Matchbox striker strip */}
        <rect
          x="52"
          y="76"
          width="76"
          height="10"
          rx="3"
          fill="none"
          className="doodle-stroke-muted"
          strokeWidth="1.9"
        />
        <line x1="62" y1="81" x2="72" y2="81" className="doodle-stroke-muted" strokeWidth="1.5" />
        <line x1="80" y1="81" x2="90" y2="81" className="doodle-stroke-muted" strokeWidth="1.5" />
        <line x1="98" y1="81" x2="108" y2="81" className="doodle-stroke-muted" strokeWidth="1.5" />

        {/* Ignition strike sparks above the strip */}
        <g className="doodle-anim-match-sparks">
          <line x1="112" y1="67" x2="105" y2="61" className="doodle-stroke-gold" strokeWidth="1.9" />
          <line x1="119" y1="65" x2="120" y2="57" className="doodle-stroke-gold" strokeWidth="1.9" />
          <line x1="126" y1="68" x2="133" y2="62" className="doodle-stroke-gold" strokeWidth="1.9" />
        </g>

        {/* Matchstick + match head + dancing flame */}
        <g className="doodle-anim-match">
          <g className="doodle-anim-match-flame">
            <path
              d="M116 14 C121 21, 125 27, 125 32.5 C125 37.5, 121 41, 116 41 C111 41, 107 37.5, 107 32.5 C107 27, 111 21, 116 14 Z"
              className="doodle-fill-gold"
            />
            <path
              d="M116 23 C118.6 27, 120.2 30.5, 120.2 33.5 C120.2 36.2, 118.4 38, 116 38 C113.6 38, 111.8 36.2, 111.8 33.5 C111.8 30.5, 113.4 27, 116 23 Z"
              fill="#FFFFFF"
              fillOpacity="0.72"
            />
          </g>
          <line x1="68" y1="68" x2="112" y2="42" className="doodle-stroke" strokeWidth="2.8" />
          <circle cx="116" cy="40" r="4.6" className="doodle-fill-gold" />
          <circle cx="116" cy="40" r="4.6" fill="none" className="doodle-stroke" strokeWidth="1.5" />
        </g>
      </svg>
    </div>
  );
}

/* Balanced figure with orbiting stars for All-Rounder */
function AllRounderDoodle({ className = '' }: DoodleProps) {
  return (
    <div className={`wrapped-doodle-stage ${className}`}>
      <svg viewBox="0 0 140 108" className="wrapped-doodle-svg" aria-hidden="true">
        <circle cx="70" cy="36" r="9" className="doodle-stroke" strokeWidth="2.3" fill="none" />
        <line x1="70" y1="45" x2="70" y2="72" className="doodle-stroke" strokeWidth="2.4" />
        <polyline points="48,54 70,50 92,54" fill="none" className="doodle-stroke" strokeWidth="2.2" />
        <polyline points="56,94 70,72 84,94" fill="none" className="doodle-stroke" strokeWidth="2.3" />
        <g className="doodle-anim-orbit">
          <circle cx="34" cy="34" r="4" className="doodle-fill-gold" />
          <circle cx="106" cy="34" r="4" className="doodle-fill-gold" />
          <circle cx="70" cy="14" r="4" className="doodle-fill-gold" />
        </g>
      </svg>
    </div>
  );
}

/* Side-view muscular arm curling a dumbbell strictly around the elbow pivot */
function MostRippedDoodle({ className = '' }: DoodleProps) {
  return (
    <div className={`wrapped-doodle-stage ${className}`}>
      <svg viewBox="0 0 160 120" className="wrapped-doodle-svg" aria-hidden="true">
        {/* Subtle motion arc */}
        <path
          d="M124 62 A 58 58 0 0 0 88 20"
          fill="none"
          className="doodle-stroke-gold doodle-anim-curl-arc"
          strokeWidth="1.8"
          strokeDasharray="4 4"
        />

        {/* Stationary shoulder & upper arm */}
        <path
          d="M28 46 C26 24, 46 16, 56 32"
          fill="none"
          className="doodle-stroke"
          strokeWidth="2.8"
        />
        <path
          d="M28 46 C30 66, 44 80, 62 76"
          fill="none"
          className="doodle-stroke"
          strokeWidth="2.8"
        />
        <path
          d="M52 44 L59 68"
          fill="none"
          className="doodle-stroke-muted"
          strokeWidth="2"
        />

        {/* Bicep peak subtly bulging in sync with the curl */}
        <path
          d="M49 30 C67 38, 70 54, 61 68"
          fill="none"
          className="doodle-stroke-gold doodle-anim-bicep-peak"
          strokeWidth="2.9"
        />

        {/* Elbow joint pivot anchor */}
        <circle cx="62" cy="74" r="3" className="doodle-fill-ink" />

        {/* Forearm + dumbbell rotating strictly around elbow (62, 74) */}
        <g className="doodle-anim-forearm-curl">
          <path
            d="M62 68 C78 63, 94 67, 108 70"
            fill="none"
            className="doodle-stroke"
            strokeWidth="2.6"
          />
          <path
            d="M62 76 C80 81, 94 78, 108 76"
            fill="none"
            className="doodle-stroke"
            strokeWidth="2.6"
          />
          {/* Top plate & collar */}
          <rect x="106" y="51" width="15" height="8" rx="2.5" className="doodle-fill-gold" />
          <rect x="109" y="60" width="9" height="4" rx="1.5" className="doodle-fill-ink" />
          {/* Fist & grip */}
          <rect
            x="107"
            y="66"
            width="13"
            height="14"
            rx="4.5"
            className="doodle-fist-fill doodle-stroke"
            strokeWidth="2.4"
          />
          {/* Bottom collar & plate */}
          <rect x="109" y="81" width="9" height="4" rx="1.5" className="doodle-fill-ink" />
          <rect x="106" y="86" width="15" height="8" rx="2.5" className="doodle-fill-gold" />
        </g>
      </svg>
    </div>
  );
}

/* Lone hiker on a tiny winding trail */
function SoloAdventurerDoodle({ className = '' }: DoodleProps) {
  return (
    <div className={`wrapped-doodle-stage ${className}`}>
      <svg viewBox="0 0 160 108" className="wrapped-doodle-svg" aria-hidden="true">
        <path
          d="M16 92 C48 92, 46 66, 78 66 C110 66, 108 42, 144 42"
          fill="none"
          className="doodle-stroke-gold"
          strokeWidth="2.2"
          strokeDasharray="4 4"
        />
        <g className="doodle-anim-trail">
          <circle cx="78" cy="26" r="8" className="doodle-stroke" strokeWidth="2.3" fill="none" />
          <line x1="78" y1="34" x2="76" y2="54" className="doodle-stroke" strokeWidth="2.3" />
          <polyline points="66,42 78,40 90,46" fill="none" className="doodle-stroke" strokeWidth="2" />
          <line x1="90" y1="46" x2="94" y2="66" className="doodle-stroke-muted" strokeWidth="1.8" />
          <polyline points="68,66 76,54 84,65" fill="none" className="doodle-stroke" strokeWidth="2.2" />
        </g>
      </svg>
    </div>
  );
}

function GrippingHandGeometry() {
  return (
    <>
      {/* Forearm & back of hand */}
      <path
        d="M8 114 C24 98, 36 86, 46 78 C48 65, 51 54, 57 46 L67 48 L67 84 C61 88, 54 90, 49 94 C38 104, 28 115, 22 124"
        className="doodle-fist-fill doodle-stroke"
        strokeWidth="2.6"
      />
      {/* Wrist tendon & knuckle contour ticks */}
      <path
        d="M39 98 L47 89 M45 101 L51 94"
        fill="none"
        className="doodle-stroke-muted"
        strokeWidth="1.4"
      />
      <path
        d="M54 55 L57 55.5 M53 63 L56 63.5 M54 71 L57 71.5"
        fill="none"
        className="doodle-stroke-muted"
        strokeWidth="1.4"
      />
      {/* Thumb curving over upper shoulder of the kettlebell */}
      <path
        d="M56 50 C57 40, 65 36, 76 38 C81 39, 82 44, 77 47 C71 48, 65 48, 61 52"
        className="doodle-fist-fill doodle-stroke"
        strokeWidth="2.4"
      />
      <path
        d="M75 40.5 C77.5 41.2, 77.8 43.8, 75.2 44.6"
        fill="none"
        className="doodle-stroke-muted"
        strokeWidth="1.2"
      />
      {/* Four distinct stacked finger capsules wrapping the front face */}
      <path
        d="M63 49 L77 49.5 C80.5 49.6, 80.5 57.4, 77 57.4 L63 57 C59.5 57, 59.5 49, 63 49 Z"
        className="doodle-fist-fill doodle-stroke"
        strokeWidth="2.3"
      />
      <path
        d="M75.4 51.5 C77.4 52.5, 77.4 54.4, 75.4 55.4"
        fill="none"
        className="doodle-stroke-muted"
        strokeWidth="1.2"
      />
      <path
        d="M61 58 L79.5 58.3 C83.4 58.4, 83.4 66.7, 79.5 66.7 L61 66.4 C57.5 66.4, 57.5 58, 61 58 Z"
        className="doodle-fist-fill doodle-stroke"
        strokeWidth="2.3"
      />
      <path
        d="M77.8 60.5 C79.8 61.5, 79.8 63.5, 77.8 64.5"
        fill="none"
        className="doodle-stroke-muted"
        strokeWidth="1.2"
      />
      <path
        d="M62 67 L78 67.3 C81.8 67.4, 81.8 75.4, 78 75.4 L62 75.2 C58.5 75.2, 58.5 67, 62 67 Z"
        className="doodle-fist-fill doodle-stroke"
        strokeWidth="2.3"
      />
      <path
        d="M76.4 69.3 C78.4 70.3, 78.4 72.2, 76.4 73.2"
        fill="none"
        className="doodle-stroke-muted"
        strokeWidth="1.2"
      />
      <path
        d="M65 75.7 L75.2 76 C78.6 76.1, 78.6 83.1, 75.2 83.1 L65 82.9 C61.5 82.9, 61.5 75.7, 65 75.7 Z"
        className="doodle-fist-fill doodle-stroke"
        strokeWidth="2.3"
      />
      <path
        d="M73.6 77.7 C75.4 78.5, 75.4 80.3, 73.6 81.1"
        fill="none"
        className="doodle-stroke-muted"
        strokeWidth="1.2"
      />
    </>
  );
}

/* Front-facing comic line-art: two anatomically gripped hands crushing a kettlebell */
function GoalCrusherDoodle({ className = '' }: DoodleProps) {
  return (
    <div className={`wrapped-doodle-stage is-crusher ${className}`}>
      <svg
        viewBox="0 0 200 132"
        className="wrapped-doodle-svg"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        {/* Ground baseline */}
        <line
          x1="20"
          y1="120"
          x2="180"
          y2="120"
          className="doodle-stroke-muted"
          strokeWidth="1.6"
          strokeDasharray="5 5"
        />

        {/* Layer 1: Intact kettlebell + handle */}
        <g className="doodle-crush-intact-bell">
          <path
            d="M82 42 C82 14, 118 14, 118 42"
            fill="none"
            className="doodle-stroke"
            strokeWidth="4.4"
          />
          <path
            d="M86 41 C86 22, 114 22, 114 41"
            fill="none"
            className="doodle-stroke-muted"
            strokeWidth="1.2"
          />
          <path
            d="M76 43 C67 52, 66 73, 73 87 C76 92, 85 95, 100 95 C115 95, 124 92, 127 87 C134 73, 133 52, 124 43 C119 38, 110 37, 100 37 C90 37, 81 38, 76 43 Z"
            className="doodle-fist-fill doodle-stroke"
            strokeWidth="2.8"
          />
          {/* Subtle interior shading/contour ticks on bell */}
          <path
            d="M82 49 C78 57, 78 69, 81 78"
            fill="none"
            className="doodle-stroke-muted"
            strokeWidth="1.3"
          />
          <path
            d="M119 79 C121 75, 122 70, 122 65"
            fill="none"
            className="doodle-stroke-muted"
            strokeWidth="1.3"
          />
        </g>

        {/* Jagged branching cracks spreading from under the fingertips */}
        <g className="doodle-crush-cracks">
          <path d="M79 54 L88 57 L95 52 L102 60" fill="none" className="doodle-crush-crack" strokeWidth="1.9" />
          <path d="M88 57 L91 66" fill="none" className="doodle-crush-crack is-cream" strokeWidth="1.4" />
          <path d="M78 71 L89 69 L97 76 L93 85" fill="none" className="doodle-crush-crack" strokeWidth="1.9" />
          <path d="M120 62 L110 60 L102 67 L107 76" fill="none" className="doodle-crush-crack" strokeWidth="1.9" />
          <path d="M110 60 L114 51" fill="none" className="doodle-crush-crack is-cream" strokeWidth="1.4" />
          <path d="M120 78 L111 77 L105 85" fill="none" className="doodle-crush-crack" strokeWidth="1.8" />
        </g>

        {/* Gold squeeze impact ticks near top shoulders and bottom wrists */}
        <g className="doodle-crush-tension">
          <path d="M67 33 L59 25 M62 39 L53 34" fill="none" className="doodle-stroke-gold" strokeWidth="1.9" />
          <path d="M133 33 L141 25 M138 39 L147 34" fill="none" className="doodle-stroke-gold" strokeWidth="1.9" />
          <path d="M67 96 L58 103 M62 90 L53 93" fill="none" className="doodle-stroke-gold" strokeWidth="1.9" />
          <path d="M133 96 L142 103 M138 90 L147 93" fill="none" className="doodle-stroke-gold" strokeWidth="1.9" />
        </g>

        {/* Layer 2: Shattered angular shards + detached tilting handle (60%-90%) */}
        <path
          d="M82 42 C82 14, 118 14, 118 42"
          fill="none"
          className="doodle-stroke doodle-crush-shard is-handle"
          strokeWidth="4.4"
        />
        <polygon points="76,43 99,38 95,53 71,56" className="doodle-fist-fill doodle-stroke doodle-crush-shard s1" strokeWidth="2.2" />
        <polygon points="100,38 124,43 128,57 107,55" className="doodle-fist-fill doodle-stroke doodle-crush-shard s2" strokeWidth="2.2" />
        <polygon points="70,58 94,55 100,66 72,76" className="doodle-fist-fill doodle-stroke doodle-crush-shard s3" strokeWidth="2.2" />
        <polygon points="95,55 107,56 112,68 97,69" className="doodle-fist-fill doodle-stroke-gold doodle-crush-shard s4" strokeWidth="2.3" />
        <polygon points="108,56 129,59 127,78 109,69" className="doodle-fist-fill doodle-stroke doodle-crush-shard s5" strokeWidth="2.2" />
        <polygon points="73,77 97,70 100,94 79,94" className="doodle-fist-fill doodle-stroke-gold doodle-crush-shard s6" strokeWidth="2.2" />
        <polygon points="100,71 126,79 121,94 101,94" className="doodle-fist-fill doodle-stroke doodle-crush-shard s7" strokeWidth="2.2" />

        {/* Layer 3: Front-facing gripping hands (forearm, back of hand, thumb, 4 curled fingers) */}
        <g className="doodle-crush-hand-left">
          <GrippingHandGeometry />
        </g>

        <g className="doodle-crush-hand-right">
          <g transform="translate(200, 0) scale(-1, 1)">
            <GrippingHandGeometry />
          </g>
        </g>
      </svg>
    </div>
  );
}

/* Stick figure climbing an upward arrow */
function OnTheRiseDoodle({ className = '' }: DoodleProps) {
  return (
    <div className={`wrapped-doodle-stage ${className}`}>
      <svg viewBox="0 0 150 110" className="wrapped-doodle-svg" aria-hidden="true">
        <polyline
          points="20,92 58,68 78,76 126,24"
          fill="none"
          className="doodle-stroke-gold"
          strokeWidth="2.8"
        />
        <polyline
          points="110,24 126,24 126,40"
          fill="none"
          className="doodle-stroke-gold"
          strokeWidth="2.8"
        />
        <g className="doodle-anim-climb">
          <circle cx="72" cy="30" r="8" className="doodle-stroke" strokeWidth="2.3" fill="none" />
          <line x1="74" y1="38" x2="80" y2="56" className="doodle-stroke" strokeWidth="2.3" />
          <polyline points="62,48 76,44 92,38" fill="none" className="doodle-stroke" strokeWidth="2" />
          <polyline points="68,68 80,56 92,64" fill="none" className="doodle-stroke" strokeWidth="2.2" />
        </g>
      </svg>
    </div>
  );
}

/* Celebrating figure in party hat under sun rays */
function WeekendChampionDoodle({ className = '' }: DoodleProps) {
  return (
    <div className={`wrapped-doodle-stage ${className}`}>
      <svg viewBox="0 0 150 112" className="wrapped-doodle-svg" aria-hidden="true">
        {/* Sun corner */}
        <circle cx="118" cy="24" r="10" className="doodle-fill-gold" opacity="0.85" />
        <g className="doodle-anim-sunrays">
          <line x1="100" y1="24" x2="94" y2="24" className="doodle-stroke-gold" strokeWidth="2" />
          <line x1="104" y1="38" x2="98" y2="44" className="doodle-stroke-gold" strokeWidth="2" />
          <line x1="118" y1="42" x2="118" y2="48" className="doodle-stroke-gold" strokeWidth="2" />
        </g>
        {/* Party hat + figure */}
        <polygon points="54,26 70,26 62,10" className="doodle-fill-gold" />
        <circle cx="62" cy="36" r="9" className="doodle-stroke" strokeWidth="2.3" fill="none" />
        <line x1="62" y1="45" x2="62" y2="74" className="doodle-stroke" strokeWidth="2.4" />
        <polyline points="42,36 62,52 84,36" fill="none" className="doodle-stroke" strokeWidth="2.2" />
        <polyline points="48,98 62,74 76,98" fill="none" className="doodle-stroke" strokeWidth="2.3" />
      </svg>
    </div>
  );
}

/* Two stick figures high-fiving */
export function FavoriteBestieDoodle({ className = '' }: DoodleProps) {
  return (
    <div className={`wrapped-doodle-stage ${className}`}>
      <svg viewBox="0 0 160 108" className="wrapped-doodle-svg" aria-hidden="true">
        {/* Left person */}
        <circle cx="50" cy="30" r="8.5" className="doodle-stroke" strokeWidth="2.3" fill="none" />
        <line x1="50" y1="39" x2="50" y2="68" className="doodle-stroke" strokeWidth="2.3" />
        <polyline points="38,94 50,68 60,94" fill="none" className="doodle-stroke" strokeWidth="2.2" />
        <polyline points="50,48 68,42 80,28" fill="none" className="doodle-stroke" strokeWidth="2.2" />
        {/* Right person */}
        <circle cx="110" cy="30" r="8.5" className="doodle-stroke" strokeWidth="2.3" fill="none" />
        <line x1="110" y1="39" x2="110" y2="68" className="doodle-stroke" strokeWidth="2.3" />
        <polyline points="100,94 110,68 122,94" fill="none" className="doodle-stroke" strokeWidth="2.2" />
        <polyline points="110,48 92,42 80,28" fill="none" className="doodle-stroke" strokeWidth="2.2" />
        {/* High-five spark */}
        <g className="doodle-anim-spark">
          <line x1="80" y1="12" x2="80" y2="20" className="doodle-stroke-gold" strokeWidth="2.2" />
          <line x1="68" y1="16" x2="73" y2="22" className="doodle-stroke-gold" strokeWidth="2" />
          <line x1="92" y1="16" x2="87" y2="22" className="doodle-stroke-gold" strokeWidth="2" />
        </g>
      </svg>
    </div>
  );
}

/* Checkmark stamp landing smoothly onto a clipboard */
function PlanKeeperDoodle({ className = '' }: DoodleProps) {
  return (
    <div className={`wrapped-doodle-stage ${className}`}>
      <svg viewBox="0 0 140 110" className="wrapped-doodle-svg" aria-hidden="true">
        <rect x="42" y="22" width="56" height="72" rx="7" fill="none" className="doodle-stroke" strokeWidth="2.3" />
        <rect x="57" y="15" width="26" height="12" rx="3" className="doodle-fill-gold" />
        <line x1="54" y1="42" x2="86" y2="42" className="doodle-stroke-muted" strokeWidth="2" />
        <line x1="54" y1="54" x2="86" y2="54" className="doodle-stroke-muted" strokeWidth="2" />
        <polyline
          points="56,72 67,82 88,58"
          fill="none"
          className="doodle-stroke-gold doodle-anim-stamp"
          strokeWidth="3.2"
        />
      </svg>
    </div>
  );
}

/* Spotlight beam sweeping across a waving figure */
function SpecialGuestDoodle({ className = '' }: DoodleProps) {
  return (
    <div className={`wrapped-doodle-stage ${className}`}>
      <svg viewBox="0 0 150 112" className="wrapped-doodle-svg" aria-hidden="true">
        <polygon points="75,6 32,102 118,102" className="doodle-beam-gold doodle-anim-beam" />
        <circle cx="75" cy="38" r="9" className="doodle-stroke" strokeWidth="2.3" fill="none" />
        <line x1="75" y1="47" x2="75" y2="76" className="doodle-stroke" strokeWidth="2.3" />
        <polyline points="62,98 75,76 88,98" fill="none" className="doodle-stroke" strokeWidth="2.3" />
        {/* Waving hand */}
        <polyline points="75,55 96,44 102,28" fill="none" className="doodle-stroke doodle-anim-wave" strokeWidth="2.2" />
        <polyline points="75,55 58,64" fill="none" className="doodle-stroke" strokeWidth="2.2" />
      </svg>
    </div>
  );
}

/* Stopwatch & glowing workout dot popping right on time */
function RealTimeRegularDoodle({ className = '' }: DoodleProps) {
  return (
    <div className={`wrapped-doodle-stage ${className}`}>
      <svg
        viewBox="0 0 140 112"
        className="wrapped-doodle-svg"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        {/* Top plunger crown */}
        <g className="doodle-anim-stopwatch-btn">
          <line x1="62" y1="14" x2="78" y2="14" className="doodle-stroke-gold" strokeWidth="2.8" />
          <line x1="70" y1="14" x2="70" y2="27" className="doodle-stroke" strokeWidth="2.4" />
        </g>
        {/* Stopwatch bezel */}
        <circle cx="70" cy="58" r="30" fill="none" className="doodle-stroke" strokeWidth="2.5" />
        {/* Cardinal clock ticks */}
        <line x1="70" y1="32" x2="70" y2="36" className="doodle-stroke-muted" strokeWidth="1.8" />
        <line x1="96" y1="58" x2="92" y2="58" className="doodle-stroke-muted" strokeWidth="1.8" />
        <line x1="70" y1="84" x2="70" y2="80" className="doodle-stroke-muted" strokeWidth="1.8" />
        <line x1="44" y1="58" x2="48" y2="58" className="doodle-stroke-muted" strokeWidth="1.8" />
        {/* Sweeping dial hand */}
        <line
          x1="70"
          y1="58"
          x2="70"
          y2="37"
          className="doodle-stroke doodle-anim-stopwatch-hand"
          strokeWidth="2.4"
        />
        {/* Central pulsing workout dot */}
        <circle cx="70" cy="58" r="6" className="doodle-fill-gold doodle-anim-dot-pop" />
      </svg>
    </div>
  );
}

/* Glowing lane & twinkling star for Track Star (longest on-track goal streak) */
function TrackStarDoodle({ className = '' }: DoodleProps) {
  return (
    <div className={`wrapped-doodle-stage is-wide ${className}`}>
      <svg
        viewBox="0 0 180 96"
        className="wrapped-doodle-svg"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        {/* Twin lane track lines */}
        <path
          d="M16 74 C 60 72, 100 54, 156 36"
          fill="none"
          className="doodle-stroke-muted"
          strokeWidth="1.8"
          strokeDasharray="4 6"
        />
        <path
          d="M16 58 C 58 56, 94 42, 140 28"
          fill="none"
          className="doodle-stroke-gold doodle-anim-track-line"
          strokeWidth="2.8"
        />
        {/* Milestone pace dots along the track */}
        <circle cx="38" cy="55" r="3" className="doodle-fill-gold" />
        <circle cx="74" cy="48" r="3" className="doodle-fill-gold" />
        <circle cx="108" cy="38" r="3" className="doodle-fill-gold" />
        {/* Spark star at the tip of the streak */}
        <path
          d="M142 14 L145.6 23.4 L155 27 L145.6 30.6 L142 40 L138.4 30.6 L129 27 L138.4 23.4 Z"
          className="doodle-fill-gold doodle-anim-track-star"
        />
      </svg>
    </div>
  );
}

/* Rolling ocean waves & cresting rider for Wave Rider */
function WaveRiderDoodle({ className = '' }: DoodleProps) {
  return (
    <div className={`wrapped-doodle-stage is-wide ${className}`}>
      <svg
        viewBox="0 0 180 100"
        className="wrapped-doodle-svg"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path
          d="M14 76 Q 38 62, 62 74 T 110 74 T 166 72"
          fill="none"
          className="doodle-stroke-muted"
          strokeWidth="2"
        />
        <g className="doodle-anim-surf">
          <path
            d="M18 58 Q 48 34, 78 54 T 138 52 Q 154 44, 166 52"
            fill="none"
            className="doodle-stroke-gold"
            strokeWidth="2.8"
          />
          <circle cx="88" cy="24" r="5.5" fill="none" className="doodle-stroke" strokeWidth="2.1" />
          <path d="M86 30 L82 43 M74 37 L98 35 M72 47 L96 42" className="doodle-stroke" strokeWidth="2.1" />
        </g>
      </svg>
    </div>
  );
}

/* Five glowing Mon-Fri rhythm pillars for Weekday Grinder */
function WeekdayGrinderDoodle({ className = '' }: DoodleProps) {
  return (
    <div className={`wrapped-doodle-stage is-wide ${className}`}>
      <svg
        viewBox="0 0 180 100"
        className="wrapped-doodle-svg"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <line x1="16" y1="84" x2="164" y2="84" className="doodle-stroke-muted" strokeWidth="1.8" />
        {/* Sun & Sat rest dashes */}
        <line x1="22" y1="78" x2="32" y2="78" className="doodle-stroke-muted" strokeWidth="2.2" />
        <line x1="148" y1="78" x2="158" y2="78" className="doodle-stroke-muted" strokeWidth="2.2" />
        {/* Mon-Fri active bars */}
        <g className="doodle-anim-bars">
          <rect x="42" y="42" width="11" height="36" rx="4" fill="none" className="doodle-stroke-gold" strokeWidth="2.2" />
          <rect x="63" y="30" width="11" height="48" rx="4" fill="none" className="doodle-stroke" strokeWidth="2.2" />
          <rect x="84" y="24" width="11" height="54" rx="4" fill="none" className="doodle-stroke-gold" strokeWidth="2.4" />
          <rect x="105" y="34" width="11" height="44" rx="4" fill="none" className="doodle-stroke" strokeWidth="2.2" />
          <rect x="126" y="38" width="11" height="40" rx="4" fill="none" className="doodle-stroke-gold" strokeWidth="2.2" />
        </g>
      </svg>
    </div>
  );
}

/* Radiant unfolding blossom for Late Bloomer */
function LateBloomerDoodle({ className = '' }: DoodleProps) {
  return (
    <div className={`wrapped-doodle-stage ${className}`}>
      <svg
        viewBox="0 0 140 108"
        className="wrapped-doodle-svg"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M70 94 Q 68 74, 70 52" fill="none" className="doodle-stroke-gold" strokeWidth="2.4" />
        <path d="M70 76 C 54 74, 52 62, 66 64" fill="none" className="doodle-stroke-muted" strokeWidth="2" />
        <g className="doodle-anim-bloom">
          <ellipse cx="70" cy="26" rx="6.5" ry="13" fill="none" className="doodle-stroke-gold" strokeWidth="2.1" />
          <ellipse cx="70" cy="26" rx="6.5" ry="13" transform="rotate(60 70 42)" fill="none" className="doodle-stroke" strokeWidth="2" />
          <ellipse cx="70" cy="26" rx="6.5" ry="13" transform="rotate(-60 70 42)" fill="none" className="doodle-stroke" strokeWidth="2" />
          <ellipse cx="70" cy="26" rx="6.5" ry="13" transform="rotate(120 70 42)" fill="none" className="doodle-stroke-gold" strokeWidth="1.9" />
          <ellipse cx="70" cy="26" rx="6.5" ry="13" transform="rotate(-120 70 42)" fill="none" className="doodle-stroke-gold" strokeWidth="1.9" />
          <circle cx="70" cy="42" r="5.5" className="doodle-fill-gold" />
        </g>
      </svg>
    </div>
  );
}

/* Lone mountain peak & crescent moon for Lone Wolf */
function LoneWolfDoodle({ className = '' }: DoodleProps) {
  return (
    <div className={`wrapped-doodle-stage is-wide ${className}`}>
      <svg
        viewBox="0 0 180 100"
        className="wrapped-doodle-svg"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        {/* Mountain ridge */}
        <polyline
          points="16,86 58,44 82,64 114,32 164,86"
          fill="none"
          className="doodle-stroke"
          strokeWidth="2.3"
        />
        <polyline
          points="100,47 114,32 128,48"
          fill="none"
          className="doodle-stroke-gold"
          strokeWidth="2.2"
        />
        {/* Crescent moon & twinkle */}
        <path
          d="M42 20 A11 11 0 1 0 56 33 A8.5 8.5 0 1 1 42 20 Z"
          className="doodle-fill-gold doodle-anim-spark"
          style={{ transformOrigin: '48px 26px' }}
        />
        <circle
          cx="144"
          cy="24"
          r="2.2"
          className="doodle-fill-gold doodle-anim-dot-pop"
          style={{ transformOrigin: '144px 24px' }}
        />
      </svg>
    </div>
  );
}

/* Concentric bullseye + flying arrow for Bold Aim */
function BoldAimDoodle({ className = '' }: DoodleProps) {
  return (
    <div className={`wrapped-doodle-stage is-wide ${className}`}>
      <svg
        viewBox="0 0 180 100"
        className="wrapped-doodle-svg"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <circle cx="128" cy="52" r="28" fill="none" className="doodle-stroke" strokeWidth="2.1" />
        <circle cx="128" cy="52" r="18" fill="none" className="doodle-stroke-gold" strokeWidth="2" />
        <circle cx="128" cy="52" r="7.5" className="doodle-fill-gold" />
        {/* Impact sparks */}
        <g className="doodle-anim-target-hit">
          <line x1="128" y1="16" x2="128" y2="10" className="doodle-stroke-gold" strokeWidth="2" />
          <line x1="158" y1="30" x2="164" y2="25" className="doodle-stroke-gold" strokeWidth="2" />
          <line x1="158" y1="74" x2="164" y2="79" className="doodle-stroke-gold" strokeWidth="2" />
        </g>
        {/* Flying arrow */}
        <g className="doodle-anim-arrow">
          <line x1="30" y1="52" x2="124" y2="52" className="doodle-stroke" strokeWidth="2.6" />
          <polyline points="114,45 125,52 114,59" fill="none" className="doodle-stroke-gold" strokeWidth="2.4" />
          <polyline points="24,46 34,52 24,58" fill="none" className="doodle-stroke-gold" strokeWidth="2" />
          <polyline points="32,46 42,52 32,58" fill="none" className="doodle-stroke" strokeWidth="1.9" />
        </g>
      </svg>
    </div>
  );
}

/* Early bird plucking a tiny worm for Early Finisher */
function EarlyFinisherDoodle({ className = '' }: DoodleProps) {
  return (
    <div className={`wrapped-doodle-stage is-wide ${className}`}>
      <svg
        viewBox="0 0 180 100"
        className="wrapped-doodle-svg"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <line x1="20" y1="84" x2="160" y2="84" className="doodle-stroke-muted" strokeWidth="2" />
        {/* Tiny wriggling gold worm on the ground */}
        <path
          d="M114 82 Q 120 75, 126 82 T 138 80"
          fill="none"
          className="doodle-stroke-gold doodle-anim-worm"
          strokeWidth="2.5"
        />
        {/* Early bird hopping & dipping beak */}
        <g className="doodle-anim-bird">
          {/* Tail & body */}
          <path
            d="M46 52 L34 45 L42 57 C 46 68, 66 72, 82 64 C 90 60, 92 48, 86 42 C 78 36, 56 40, 46 52 Z"
            fill="none"
            className="doodle-stroke"
            strokeWidth="2.3"
          />
          {/* Wing */}
          <path d="M56 54 Q 68 48, 76 58" fill="none" className="doodle-stroke-gold" strokeWidth="2" />
          {/* Eye */}
          <circle cx="80" cy="46" r="1.8" className="doodle-fill-gold" />
          {/* Beak reaching toward worm */}
          <polyline points="88,46 104,54 88,52" fill="none" className="doodle-stroke-gold" strokeWidth="2.2" />
          {/* Legs */}
          <line x1="64" y1="68" x2="62" y2="84" className="doodle-stroke" strokeWidth="2" />
          <line x1="73" y1="67" x2="75" y2="84" className="doodle-stroke" strokeWidth="2" />
        </g>
      </svg>
    </div>
  );
}

/* 52-tick full circle orbit ring for Year-Rounder */
function YearRounderDoodle({ className = '' }: DoodleProps) {
  return (
    <div className={`wrapped-doodle-stage ${className}`}>
      <svg
        viewBox="0 0 140 108"
        className="wrapped-doodle-svg"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <circle cx="70" cy="54" r="34" fill="none" className="doodle-stroke-muted" strokeWidth="1.8" strokeDasharray="3 5" />
        <circle cx="70" cy="54" r="24" fill="none" className="doodle-stroke-gold" strokeWidth="2.1" />
        {/* 4 seasonal cardinal ticks */}
        <line x1="70" y1="14" x2="70" y2="21" className="doodle-stroke-gold" strokeWidth="2.3" />
        <line x1="110" y1="54" x2="103" y2="54" className="doodle-stroke-gold" strokeWidth="2.3" />
        <line x1="70" y1="94" x2="70" y2="87" className="doodle-stroke-gold" strokeWidth="2.3" />
        <line x1="30" y1="54" x2="37" y2="54" className="doodle-stroke-gold" strokeWidth="2.3" />
        {/* Continuous 360-degree orbiting dot */}
        <g className="doodle-anim-year-orbit">
          <circle cx="70" cy="20" r="4.8" className="doodle-fill-gold" />
        </g>
      </svg>
    </div>
  );
}

/* Simple flipping calendar page for Weekday Specialist / Month MVP */
function CalendarFlipDoodle({ className = '' }: DoodleProps) {
  return (
    <div className={`wrapped-doodle-stage ${className}`}>
      <svg viewBox="0 0 140 108" className="wrapped-doodle-svg" aria-hidden="true">
        <rect x="36" y="24" width="68" height="62" rx="8" fill="none" className="doodle-stroke" strokeWidth="2.3" />
        <line x1="36" y1="42" x2="104" y2="42" className="doodle-stroke" strokeWidth="2" />
        <line x1="54" y1="16" x2="54" y2="30" className="doodle-stroke-gold" strokeWidth="2.6" />
        <line x1="86" y1="16" x2="86" y2="30" className="doodle-stroke-gold" strokeWidth="2.6" />
        <g className="doodle-anim-calflip">
          <rect x="46" y="50" width="48" height="28" rx="4" fill="none" className="doodle-stroke-gold" strokeWidth="2" />
          <circle cx="70" cy="64" r="4.5" className="doodle-fill-gold" />
        </g>
      </svg>
    </div>
  );
}

/* Rising sun over the horizon for Rise and Grind (first workout of the year) */
function RiseAndGrindDoodle({ className = '' }: DoodleProps) {
  return (
    <div className={`wrapped-doodle-stage ${className}`}>
      <svg
        viewBox="0 0 140 108"
        className="wrapped-doodle-svg"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path
          d="M42 70 A28 28 0 0 1 98 70"
          fill="none"
          className="doodle-stroke-gold"
          strokeWidth="2.5"
        />
        <circle cx="70" cy="70" r="14" className="doodle-fill-gold doodle-anim-self-pop" />
        <line x1="20" y1="70" x2="120" y2="70" className="doodle-stroke" strokeWidth="2.4" />
        <line x1="34" y1="80" x2="106" y2="80" className="doodle-stroke-muted" strokeWidth="1.6" strokeDasharray="4 6" />
        <line x1="70" y1="33" x2="70" y2="22" className="doodle-stroke-gold doodle-anim-rise-ray" strokeWidth="2.4" />
        <line x1="48" y1="42" x2="40" y2="34" className="doodle-stroke-gold doodle-anim-rise-ray" strokeWidth="2.2" />
        <line x1="92" y1="42" x2="100" y2="34" className="doodle-stroke-gold doodle-anim-rise-ray" strokeWidth="2.2" />
        <line x1="36" y1="57" x2="26" y2="54" className="doodle-stroke-gold doodle-anim-rise-ray" strokeWidth="2.2" />
        <line x1="104" y1="57" x2="114" y2="54" className="doodle-stroke-gold doodle-anim-rise-ray" strokeWidth="2.2" />
      </svg>
    </div>
  );
}

/* Train caboose with glowing rear lantern for Caboose (last workout of the year) */
function CabooseDoodle({ className = '' }: DoodleProps) {
  return (
    <div className={`wrapped-doodle-stage is-wide ${className}`}>
      <svg
        viewBox="0 0 180 100"
        className="wrapped-doodle-svg"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <line x1="18" y1="82" x2="162" y2="82" className="doodle-stroke-muted" strokeWidth="1.8" strokeDasharray="5 5" />
        <g className="doodle-anim-caboose">
          {/* Cupola + cabin */}
          <rect x="64" y="22" width="38" height="14" rx="3" fill="none" className="doodle-stroke" strokeWidth="2.2" />
          <line x1="58" y1="22" x2="108" y2="22" className="doodle-stroke-gold" strokeWidth="2.5" />
          <rect x="44" y="36" width="84" height="32" rx="6" fill="none" className="doodle-stroke" strokeWidth="2.4" />
          <line x1="36" y1="36" x2="136" y2="36" className="doodle-stroke" strokeWidth="2.4" />
          {/* Cabin windows */}
          <rect x="57" y="45" width="14" height="12" rx="2" fill="none" className="doodle-stroke-muted" strokeWidth="1.8" />
          <rect x="81" y="45" width="14" height="12" rx="2" fill="none" className="doodle-stroke-muted" strokeWidth="1.8" />
          <rect x="105" y="45" width="12" height="12" rx="2" fill="none" className="doodle-stroke-muted" strokeWidth="1.8" />
          {/* Wheels */}
          <circle cx="62" cy="75" r="7" fill="none" className="doodle-stroke" strokeWidth="2.3" />
          <circle cx="110" cy="75" r="7" fill="none" className="doodle-stroke" strokeWidth="2.3" />
          {/* Glowing rear lantern */}
          <line x1="128" y1="54" x2="140" y2="54" className="doodle-stroke" strokeWidth="2" />
          <circle cx="144" cy="54" r="5" className="doodle-fill-gold doodle-anim-self-pop" />
        </g>
      </svg>
    </div>
  );
}

/* Front-runner dot & checkered flag ahead of the pack for Line Leader */
function LineLeaderDoodle({ className = '' }: DoodleProps) {
  return (
    <div className={`wrapped-doodle-stage is-wide ${className}`}>
      <svg
        viewBox="0 0 180 96"
        className="wrapped-doodle-svg"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <line x1="18" y1="68" x2="162" y2="68" className="doodle-stroke-muted" strokeWidth="1.6" strokeDasharray="4 6" />
        {/* Trailing pack */}
        <circle cx="38" cy="60" r="5" fill="none" className="doodle-stroke-muted" strokeWidth="2" />
        <circle cx="62" cy="60" r="5" fill="none" className="doodle-stroke-muted" strokeWidth="2" />
        <circle cx="86" cy="60" r="5" fill="none" className="doodle-stroke" strokeWidth="2" />
        {/* Leader */}
        <circle cx="126" cy="58" r="7" className="doodle-fill-gold doodle-anim-self-pop" />
        {/* #1 Flag */}
        <line x1="126" y1="51" x2="126" y2="20" className="doodle-stroke" strokeWidth="2.3" />
        <path d="M126 20 L152 27 L126 36 Z" className="doodle-fill-gold doodle-anim-flag-wave" />
      </svg>
    </div>
  );
}

/* Crescent moon and wide-awake stars for Night Owl */
function NightOwlDoodle({ className = '' }: DoodleProps) {
  return (
    <div className={`wrapped-doodle-stage ${className}`}>
      <svg
        viewBox="0 0 140 108"
        className="wrapped-doodle-svg"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        {/* Crescent moon */}
        <path
          d="M84 22 A28 28 0 1 0 102 74 A21 21 0 1 1 84 22 Z"
          fill="none"
          className="doodle-stroke-gold"
          strokeWidth="2.4"
        />
        {/* Owl eyes inside night vignette */}
        <circle cx="52" cy="60" r="9" fill="none" className="doodle-stroke" strokeWidth="2.2" />
        <circle cx="72" cy="60" r="9" fill="none" className="doodle-stroke" strokeWidth="2.2" />
        <circle cx="52" cy="60" r="3" className="doodle-fill-gold" />
        <circle cx="72" cy="60" r="3" className="doodle-fill-gold" />
        <path d="M59 68 L62 73 L65 68" fill="none" className="doodle-stroke-gold" strokeWidth="2" />
        {/* Twinkling stars */}
        <circle cx="30" cy="30" r="2.8" className="doodle-fill-gold doodle-anim-self-pop" />
        <circle cx="106" cy="32" r="2.3" className="doodle-fill-gold" />
        <circle cx="110" cy="54" r="1.8" className="doodle-fill-gold" />
      </svg>
    </div>
  );
}

/* Gold spark/flame badge icon for Goal Longest Run reveal */
export function FlameSparkIcon({ className = '' }: DoodleProps) {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      <path
        d="M12.5 2.5 C13.2 6.4 17 8.4 17 13 C17 16.5 14.6 19.5 12 19.5 C9.4 19.5 7 16.8 7 13.5 C7 10.7 8.8 8.7 9.8 7.5 C10.2 9.4 11.4 10.1 12.2 10.1 C11.4 7.7 11.5 5 12.5 2.5 Z"
        className="doodle-fill-gold"
      />
      <path
        d="M12 19.5 C13.7 19.5 14.8 18 14.8 16.2 C14.8 14.5 13.2 13.5 12.5 12.1 C11.5 13.3 10.2 14.4 10.2 16.2 C10.2 18 11 19.5 12 19.5 Z"
        fill="#FFFFFF"
        fillOpacity="0.65"
      />
      <circle cx="5" cy="6.5" r="1.3" className="doodle-fill-gold" />
      <circle cx="19.5" cy="7.5" r="1.1" className="doodle-fill-gold" />
    </svg>
  );
}

/* Fine-line gold minimalist kettlebell + spark centerpiece for Cover Slide */
export function CoverEmblem({ className = '' }: DoodleProps) {
  return (
    <svg
      width="44"
      height="44"
      viewBox="0 0 48 48"
      fill="none"
      className={className}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path
        d="M17.5 17.5 C17.5 10.5, 30.5 10.5, 30.5 17.5"
        className="doodle-stroke-gold"
        strokeWidth="2.1"
      />
      <path
        d="M14.5 19.5 C11 24, 10.5 32.5, 13.5 38.5 C15 41.2, 18.5 42.5, 24 42.5 C29.5 42.5, 33 41.2, 34.5 38.5 C37.5 32.5, 37 24, 33.5 19.5 C31.5 17.2, 28 16.5, 24 16.5 C20 16.5, 16.5 17.2, 14.5 19.5 Z"
        className="doodle-stroke-gold"
        strokeWidth="2"
      />
      <path
        d="M24 23.5 Q25.2 28.5 29.8 29.5 Q25.2 30.5 24 35.5 Q22.8 30.5 18.2 29.5 Q22.8 28.5 24 23.5 Z"
        className="doodle-fill-gold"
      />
    </svg>
  );
}

/* Fine-line gold keepsake envelope emblem for Note to Next Year */
export function NoteEmblem({ className = '' }: DoodleProps) {
  return (
    <svg
      width="42"
      height="42"
      viewBox="0 0 44 44"
      fill="none"
      className={className}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <rect
        x="6"
        y="11"
        width="32"
        height="22"
        rx="4"
        className="doodle-stroke-gold"
        strokeWidth="2"
      />
      <path
        d="M7 13 L22 24.5 L37 13"
        className="doodle-stroke-gold"
        strokeWidth="1.9"
      />
      <path
        d="M22 19 Q22.7 21.8 25.5 22.5 Q22.7 23.2 22 26 Q21.3 23.2 18.5 22.5 Q21.3 21.8 22 19 Z"
        className="doodle-fill-gold"
      />
    </svg>
  );
}

const GALLERY_PERSONALITIES: ReadonlyArray<{ id: PersonalityId; label: string }> = [
  { id: 'metronome', label: 'Metronome' },
  { id: 'streaker', label: 'Streaker' },
  { id: 'comeback_kid', label: 'Comeback Kid' },
  { id: 'wave_rider', label: 'Wave Rider' },
  { id: 'weekday_grinder', label: 'Weekday Grinder' },
  { id: 'weekend_warrior', label: 'Weekend Warrior' },
  { id: 'late_bloomer', label: 'Late Bloomer' },
  { id: 'lone_wolf', label: 'Lone Wolf' },
  { id: 'just_getting_started', label: 'Just Getting Started' },
  { id: 'all_rounder', label: 'All-Rounder' },
];

const GALLERY_AWARDS: ReadonlyArray<{ id: string; label: string }> = [
  { id: 'most_ripped', label: 'Most Ripped' },
  { id: 'most_consistent', label: 'Most Consistent' },
  { id: 'best_comeback', label: 'Comeback Master' },
  { id: 'goal_crusher', label: 'Goal Crusher' },
  { id: 'track_star', label: 'Track Star' },
  { id: 'on_the_rise', label: 'On the Rise' },
  { id: 'bold_aim', label: 'Bold Aim' },
  { id: 'weekend_champion', label: 'Weekend Champion' },
  { id: 'early_finisher', label: 'Early Finisher' },
  { id: 'solo_adventurer', label: 'Solo Adventurer' },
  { id: 'favorite_bestie', label: 'Favorite Bestie' },
  { id: 'master_plan_keeper', label: 'Master Plan Keeper' },
  { id: 'real_time_regular', label: 'Real-Time Regular' },
  { id: 'line_leader', label: 'Line Leader' },
  { id: 'night_owl', label: 'Night Owl' },
  { id: 'rise_and_grind', label: 'Rise and Grind' },
  { id: 'caboose', label: 'Caboose' },
  { id: 'year_rounder', label: 'Year-Rounder' },
  { id: 'special_guest', label: 'Special Guest' },
  { id: 'weekday_specialist', label: 'Calendar Specialist' },
];

/** Developer-only gallery displaying every Personality, Award, and Emblem doodle side by side. */
export function WrappedDoodleGallery({
  embedded = false,
  onClose,
}: {
  embedded?: boolean;
  onClose?: () => void;
}) {
  return (
    <div className={`doodle-gallery-root ${embedded ? 'is-embedded' : 'is-standalone'}`}>
      {!embedded && (
        <div className="doodle-gallery-topbar">
          <div>
            <h1 className="doodle-gallery-title">Wrapped Animations Gallery</h1>
            <p className="doodle-gallery-sub">
              Dev preview of all 10 Personality doodles, {GALLERY_AWARDS.length} Award doodles, and UI emblems.
            </p>
          </div>
          {onClose && (
            <button type="button" className="doodle-gallery-back" onClick={onClose}>
              Back to app
            </button>
          )}
        </div>
      )}

      <section className="doodle-gallery-section">
        <h3 className="doodle-gallery-heading">Workout Personalities ({GALLERY_PERSONALITIES.length})</h3>
        <div className="doodle-gallery-grid">
          {GALLERY_PERSONALITIES.map((item) => (
            <div key={item.id} className="doodle-gallery-card">
              <div className="doodle-gallery-stage">
                <PersonalityDoodle personalityId={item.id} />
              </div>
              <span className="doodle-gallery-label">{item.label}</span>
              <code className="doodle-gallery-id">{item.id}</code>
            </div>
          ))}
        </div>
      </section>

      <section className="doodle-gallery-section">
        <h3 className="doodle-gallery-heading">Group Awards ({GALLERY_AWARDS.length})</h3>
        <div className="doodle-gallery-grid">
          {GALLERY_AWARDS.map((item) => (
            <div key={item.id} className="doodle-gallery-card">
              <div className="doodle-gallery-stage">
                <AwardDoodle awardId={item.id} />
              </div>
              <span className="doodle-gallery-label">{item.label}</span>
              <code className="doodle-gallery-id">{item.id}</code>
            </div>
          ))}
        </div>
      </section>

      <section className="doodle-gallery-section">
        <h3 className="doodle-gallery-heading">Wrapped Emblems (3)</h3>
        <div className="doodle-gallery-grid">
          <div className="doodle-gallery-card">
            <div className="doodle-gallery-stage">
              <CoverEmblem />
            </div>
            <span className="doodle-gallery-label">Cover Emblem</span>
            <code className="doodle-gallery-id">CoverEmblem</code>
          </div>
          <div className="doodle-gallery-card">
            <div className="doodle-gallery-stage">
              <NoteEmblem />
            </div>
            <span className="doodle-gallery-label">Note Emblem</span>
            <code className="doodle-gallery-id">NoteEmblem</code>
          </div>
          <div className="doodle-gallery-card">
            <div className="doodle-gallery-stage">
              <FlameSparkIcon />
            </div>
            <span className="doodle-gallery-label">Flame Spark</span>
            <code className="doodle-gallery-id">FlameSparkIcon</code>
          </div>
        </div>
      </section>
    </div>
  );
}
