import React, { useEffect, useRef } from "react";
import ReactDOM from "react-dom/client";
import { AnimatePresence, motion, useDragControls } from "framer-motion";
import type { HTMLMotionProps } from "framer-motion";
import "./styles.css";

type EventKind = "confirmed" | "tentative" | "compact";

type CalendarEvent = {
  id: string;
  title: string;
  meta: string;
  detail?: string;
  day: 0 | 1 | 2;
  top: number;
  height: number;
  kind: EventKind;
};

type DayHeader = {
  weekday: string;
  date: string;
  selected?: boolean;
};

type HorizontalScrollSync = {
  calendarRef: React.RefObject<HTMLElement | null>;
  dayRef: React.RefObject<HTMLDivElement | null>;
  allDayRef: React.RefObject<HTMLDivElement | null>;
  syncScroll: (source: React.RefObject<HTMLElement | HTMLDivElement | null>) => void;
};

type Attendee = {
  id: string;
  name: string;
  badge: "필수" | "선택";
  avatarColor: string;
  isSelf?: boolean;
};

type AddFlowView = "form" | "recommendations" | "results";

const events: CalendarEvent[] = [
  { id: "weekly", title: "PD 위클리", meta: "12:30", day: 0, top: 206, height: 26, kind: "compact" },
  { id: "team", title: "팀 미팅", meta: "12:30", day: 1, top: 265, height: 27, kind: "compact" },
  { id: "field-am", title: "외근", meta: "11:00 - 13:00,", detail: "강남구", day: 2, top: 174, height: 118, kind: "confirmed" },
  { id: "policy", title: "정책 논의", meta: "15:00 - 16:00,", detail: "회의실 7A", day: 0, top: 414, height: 58, kind: "confirmed" },
  { id: "coffee", title: "커피챗해요", meta: "15:30", day: 1, top: 446, height: 26, kind: "compact" },
  { id: "qa", title: "2차 QA", meta: "17:00 - 18:00,", detail: "회의실 3A", day: 1, top: 534, height: 58, kind: "tentative" },
  { id: "field-pm", title: "외근", meta: "17:00 - 20:00,", detail: "서초구", day: 2, top: 534, height: 176, kind: "confirmed" },
];

const hours = [...Array.from({ length: 23 }, (_, index) => `${String(index + 1).padStart(2, "0")}:00`), "00:00"];
const defaultDayHeaders: DayHeader[] = [
  { weekday: "월", date: "3", selected: true },
  { weekday: "화", date: "4" },
  { weekday: "화", date: "5" },
];
const allDayItems = [
  { type: "memo", label: "회의 준비" },
  { type: "add", label: "추가" },
  { type: "memo", label: "외근" },
  { type: "empty", label: "" },
  { type: "empty", label: "" },
];
const calendarOffsetTop = 174;
const initialVisibleHour = 11;
const hourRowHeight = 60;
const timelinePaddingY = 16;
const initialScrollTop = timelinePaddingY + (initialVisibleHour - 1) * hourRowHeight;
const currentTimeMinutes = 13 * 60 + 30;
const currentTimeLabel = "13:30";
const currentRangeStartHour = Math.floor(currentTimeMinutes / 60);
const currentRangeEndHour = Math.ceil(currentTimeMinutes / 60);
const touchDownTransition = { type: "spring", stiffness: 1000, damping: 55 } as const;
const touchUpTransition = { type: "spring", stiffness: 800, damping: 55 } as const;
const addFlowTransition = { type: "spring", stiffness: 480, damping: 50 } as const;
const pushTransition = { type: "spring", stiffness: 480, damping: 50 } as const;
const timeResultsListTransition = { type: "spring", stiffness: 454, damping: 50 } as const;
const attendeeHeightTransition = { type: "spring", stiffness: 800, damping: 55 } as const;
const candidateOpacityTransition = { type: "spring", stiffness: 1000, damping: 55 } as const;
const candidateDateLineHeight = 18;
const candidateDateLineGap = 8;
const resultCardInitialY = 300;
const resultCardStaggerDelay = 0.03;
const detailTimelineStartHour = 1;
const detailTimelineTopPadding = 174;
const detailTimelineLineTop = 54;
const detailTimelineBottomPadding = 460;
const detailSheetCollapsedTop = 464;
const detailSheetExpandedTopRatio = 0.12;
const detailDayDateWidth = 38;
const detailDayStripGap = 16;
const detailAvailableGroupWidth = 112;
const detailFocusGroupWidth = 84;
const detailGroupGap = 5;
const detailSuggestedEventLeft = 48;
const detailSuggestedEventWidth = 121;
const detailBusyEventWidth = 84;
const detailBusyEventGap = 5;
const resultListVariants = {
  hidden: {},
  show: {
    transition: {
      staggerChildren: resultCardStaggerDelay,
    },
  },
} as const;
const addFlowButtonCompactWidth = 88;
const addFlowButtonHorizontalInset = 16;
const addFlowButtonCompactBottom = 30;
const addFlowButtonExpandedBottom = 91;
const addFlowSearchDismissY = -100;
const addFlowStaggerDelay = 0.02;
const addFlowStaggerItemCount = 5;
const addFlowInitialY = addFlowButtonExpandedBottom - addFlowButtonCompactBottom;
const meetingDurationLabel = "1시간";
const selfAvatarColor = "#2BA46F";
const avatarPalette = [
  selfAvatarColor,
  "#788020",
  "#2B8DA4",
  "#A44F2B",
  "#2B6FA4",
  "#6B5AA4",
  "#A43B58",
  "#347A2D",
  "#8A5A12",
  "#8A3F8E",
  "#276C7A",
  "#9EA42B",
] as const;

function addFlowEntranceTransition(delay: number) {
  return {
    y: { ...addFlowTransition, delay },
    opacity: { ...addFlowTransition, delay },
    layout: attendeeHeightTransition,
  };
}

function addFlowReverseStaggerDelay(indexFromTop: number) {
  return (addFlowStaggerItemCount - 1 - indexFromTop) * addFlowStaggerDelay;
}

function normalizeHexColor(color: string) {
  return color.toUpperCase();
}

function getRelativeLuminance(hexColor: string) {
  const hex = normalizeHexColor(hexColor).replace("#", "");
  const channels = [0, 2, 4].map((start) => {
    const value = Number.parseInt(hex.slice(start, start + 2), 16) / 255;

    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });

  return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722;
}

function hasWhiteTextContrast(hexColor: string) {
  return 1.05 / (getRelativeLuminance(hexColor) + 0.05) >= 4.5;
}

function hslToHex(hue: number, saturation: number, lightness: number) {
  const chroma = (1 - Math.abs(2 * lightness - 1)) * saturation;
  const huePrime = hue / 60;
  const x = chroma * (1 - Math.abs((huePrime % 2) - 1));
  const [r1, g1, b1] =
    huePrime < 1 ? [chroma, x, 0] :
    huePrime < 2 ? [x, chroma, 0] :
    huePrime < 3 ? [0, chroma, x] :
    huePrime < 4 ? [0, x, chroma] :
    huePrime < 5 ? [x, 0, chroma] :
    [chroma, 0, x];
  const match = lightness - chroma / 2;
  const toHex = (value: number) => Math.round((value + match) * 255).toString(16).padStart(2, "0").toUpperCase();

  return `#${toHex(r1)}${toHex(g1)}${toHex(b1)}`;
}

function pickUniqueAvatarColor(usedColors: string[]) {
  const usedColorSet = new Set(usedColors.map(normalizeHexColor));
  const availablePalette = avatarPalette.filter((color) => !usedColorSet.has(normalizeHexColor(color)) && hasWhiteTextContrast(color));

  if (availablePalette.length > 0) {
    return availablePalette[Math.floor(Math.random() * availablePalette.length)];
  }

  for (let attempt = 0; attempt < 360; attempt += 1) {
    const hue = (Math.floor(Math.random() * 360) + attempt * 137) % 360;
    const generatedColor = hslToHex(hue, 0.58, 0.34);

    if (!usedColorSet.has(generatedColor) && hasWhiteTextContrast(generatedColor)) {
      return generatedColor;
    }
  }

  return hslToHex((usedColorSet.size * 137) % 360, 0.62, 0.3);
}

function ensureUniqueAttendeeColors(attendees: Attendee[]) {
  const hasSelfAttendee = attendees.some((attendee) => attendee.isSelf);
  const usedColors: string[] = hasSelfAttendee ? [normalizeHexColor(selfAvatarColor)] : [];
  let didChange = false;

  const nextAttendees = attendees.map((attendee) => {
    if (attendee.isSelf) {
      if (normalizeHexColor(attendee.avatarColor) !== normalizeHexColor(selfAvatarColor)) {
        didChange = true;
        return { ...attendee, avatarColor: selfAvatarColor };
      }

      return attendee;
    }

    const normalizedColor = normalizeHexColor(attendee.avatarColor);

    if (!usedColors.includes(normalizedColor) && hasWhiteTextContrast(normalizedColor)) {
      usedColors.push(normalizedColor);
      return attendee;
    }

    didChange = true;
    const avatarColor = pickUniqueAvatarColor(usedColors);
    usedColors.push(normalizeHexColor(avatarColor));

    return { ...attendee, avatarColor };
  });

  return didChange ? nextAttendees : attendees;
}

function PressableButton({
  animate,
  transition,
  onPointerDown,
  onPointerUp,
  onPointerCancel,
  onPointerLeave,
  pressedScale = 0.95,
  ...props
}: HTMLMotionProps<"button"> & { pressedScale?: number }) {
  const [isPressed, setIsPressed] = React.useState(false);
  const scaleTransition = isPressed ? touchDownTransition : touchUpTransition;

  return (
    <motion.button
      {...props}
      animate={{ ...(typeof animate === "object" && !Array.isArray(animate) ? animate : {}), scale: isPressed ? pressedScale : 1 }}
      transition={{ ...(typeof transition === "object" && !Array.isArray(transition) ? transition : {}), scale: scaleTransition }}
      onPointerDown={(event) => {
        setIsPressed(true);
        onPointerDown?.(event);
      }}
      onPointerUp={(event) => {
        setIsPressed(false);
        onPointerUp?.(event);
      }}
      onPointerCancel={(event) => {
        setIsPressed(false);
        onPointerCancel?.(event);
      }}
      onPointerLeave={(event) => {
        setIsPressed(false);
        onPointerLeave?.(event);
      }}
    />
  );
}

function StatusBar() {
  return (
    <div className="status-bar" aria-hidden="true">
      <img className="status-bar-image" src="/assets/status-bar-iphone.png" alt="" />
    </div>
  );
}

function Header({
  dayRef,
  allDayRef,
  dayHeaders,
}: Pick<HorizontalScrollSync, "dayRef" | "allDayRef"> & {
  dayHeaders: DayHeader[];
}) {
  const visibleAllDayItems = allDayItems.slice(0, dayHeaders.length);

  return (
    <header className="header">
      <StatusBar />
      <div className="month-row">
        <PressableButton className="month-button" aria-label="월 선택">
          <span>7월</span>
          <img src="/assets/icon-chevron-down.svg" alt="" className="header-icon" />
        </PressableButton>
        <div className="avatar" style={{ backgroundColor: selfAvatarColor }} aria-label="김 프로필">김</div>
      </div>
      <div className="day-row" aria-label="날짜 선택">
        <div className="day-gutter" />
        <div className="day-carousel" ref={dayRef}>
          <div className="day-track">
            {dayHeaders.map((day) => (
              <div className={`day ${day.selected ? "selected" : ""}`} key={`${day.weekday}-${day.date}`}>
                <span>{day.weekday}</span>
                <strong>{day.date}</strong>
              </div>
            ))}
          </div>
        </div>
      </div>
      <div className="all-day-row">
        <div className="today-label">오늘</div>
        <div className="all-day-carousel" ref={allDayRef}>
          <div className="pill-list">
            {visibleAllDayItems.map((item, index) => {
              if (item.type === "add") {
                return (
                  <PressableButton className="add-inline" aria-label="종일 일정 추가" key={`${item.type}-${index}`}>
                    <img src="/assets/icon-add-inline.svg" alt="" className="pill-icon" />
                    <span>{item.label}</span>
                  </PressableButton>
                );
              }

              if (item.type === "empty") {
                return <div className="empty-day-pill" key={`${item.type}-${index}`} />;
              }

              return (
                <div className="memo-pill" key={`${item.type}-${index}`}>
                  <img src="/assets/icon-memo.svg" alt="" className="pill-icon" />
                  <span>{item.label}</span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </header>
  );
}

function EventCard({ event, index, isNew }: { event: CalendarEvent; index: number; isNew?: boolean }) {
  const [isPressed, setIsPressed] = React.useState(false);
  const className = `event-card ${event.kind} day-${event.day}`;
  const eventStyle = {
    "--event-top": `${event.top - calendarOffsetTop + initialScrollTop}px`,
    "--event-height": `${event.height}px`,
  } as React.CSSProperties;

  return (
    <motion.div
      className={className}
      style={eventStyle}
      initial={{ opacity: 0, y: 6, scale: 1 }}
      animate={{ opacity: 1, y: 0, scale: isPressed ? 0.98 : isNew ? [1, 1.18, 1] : 1 }}
      transition={{
        opacity: { duration: 0.28, delay: 0.03 * index, ease: "easeOut" },
        y: { duration: 0.28, delay: 0.03 * index, ease: "easeOut" },
        scale: isPressed
          ? touchDownTransition
          : isNew
            ? { type: "spring", stiffness: 620, damping: 18, delay: 0.18 }
            : touchUpTransition,
      }}
      onPointerDown={() => setIsPressed(true)}
      onPointerUp={() => setIsPressed(false)}
      onPointerCancel={() => setIsPressed(false)}
      onPointerLeave={() => setIsPressed(false)}
    >
      <strong>{event.title}</strong>
      {event.kind === "compact" ? (
        <span>{event.meta}</span>
      ) : (
        <p>
          {event.meta}
          <br />
          {event.detail}
        </p>
      )}
    </motion.div>
  );
}

function CalendarGrid({
  calendarRef,
  calendarEvents,
  newEventId,
  dayHeaders,
  showNowIndicator,
}: Pick<HorizontalScrollSync, "calendarRef"> & {
  calendarEvents: CalendarEvent[];
  newEventId: string | null;
  dayHeaders: DayHeader[];
  showNowIndicator: boolean;
}) {
  useEffect(() => {
    calendarRef.current?.scrollTo({ top: initialScrollTop });
  }, []);

  return (
    <main className="calendar" ref={calendarRef}>
      <div className="calendar-content">
        <div className="calendar-snap-track" aria-hidden="true">
          {dayHeaders.map((day) => (
            <div className="calendar-snap-point" key={`snap-${day.date}`} />
          ))}
        </div>
        <div className="grid-bg" />
        <div className="time-column" aria-hidden="true">
          {hours.map((hour, index) => (
            <span key={hour} style={{ "--hour-top": `${timelinePaddingY + index * hourRowHeight}px` } as React.CSSProperties}>
              {hour}
            </span>
          ))}
        </div>
        {showNowIndicator && (
          <div className="now-indicator" aria-hidden="true">
            <span className="now-label">{currentTimeLabel}</span>
            <span className="dot" />
            <span className="line" />
            <span className="tick" />
          </div>
        )}
        {calendarEvents.map((event, index) => (
          <EventCard event={event} index={index} isNew={event.id === newEventId} key={event.id} />
        ))}
      </div>
    </main>
  );
}

function useViewportWidth() {
  const [viewportWidth, setViewportWidth] = React.useState(() => window.innerWidth);

  useEffect(() => {
    const updateViewportWidth = () => setViewportWidth(window.innerWidth);

    window.addEventListener("resize", updateViewportWidth);
    return () => window.removeEventListener("resize", updateViewportWidth);
  }, []);

  return viewportWidth;
}

function useViewportHeight() {
  const [viewportHeight, setViewportHeight] = React.useState(() => window.innerHeight);

  useEffect(() => {
    const updateViewportHeight = () => setViewportHeight(window.innerHeight);

    window.addEventListener("resize", updateViewportHeight);
    return () => window.removeEventListener("resize", updateViewportHeight);
  }, []);

  return viewportHeight;
}

function AddFlowPrimaryButton({
  isOpen,
  isPushed = false,
  isLoading = false,
  isDismissing = false,
  isReturning = false,
  disableMotion = false,
  openLabel = "시간 검색",
  compactLabel = "추가",
  zIndex = 70,
  openBottom = addFlowButtonExpandedBottom,
  compactBottom = addFlowButtonCompactBottom,
  onClick,
}: {
  isOpen: boolean;
  isPushed?: boolean;
  isLoading?: boolean;
  isDismissing?: boolean;
  isReturning?: boolean;
  disableMotion?: boolean;
  openLabel?: string;
  compactLabel?: string;
  zIndex?: number;
  openBottom?: number;
  compactBottom?: number;
  onClick: () => void;
}) {
  const [isPressed, setIsPressed] = React.useState(false);
  const viewportWidth = useViewportWidth();
  const compactLeft = (viewportWidth - addFlowButtonCompactWidth) / 2;
  const expandedWidth = viewportWidth - addFlowButtonHorizontalInset * 2;
  const buttonBottom = isOpen ? openBottom : compactBottom;
  const compactContentTransition = isOpen
    ? { duration: 0.05, ease: "easeOut" }
    : addFlowTransition;
  const instantTransition = { duration: 0 } as const;
  const buttonTransition = disableMotion ? instantTransition : addFlowTransition;
  const labelTransition = disableMotion ? { duration: 0 } : { duration: 0.12 };
  const labelExitTransition = disableMotion ? { duration: 0 } : { duration: 0.05 };

  return (
    <motion.button
      className={`add-flow-primary-button ${isOpen ? "expanded" : "compact"}`}
      type="button"
      aria-label={isLoading ? "시간 검색 중" : isOpen ? openLabel : compactLabel}
      disabled={isLoading || isDismissing}
      initial={false}
      animate={{
        left: isOpen ? addFlowButtonHorizontalInset : compactLeft,
        x: isPushed ? "-24vw" : "0vw",
        y: isDismissing || isReturning ? addFlowSearchDismissY : 0,
        opacity: isDismissing || isReturning ? 0 : 1,
        width: isOpen ? expandedWidth : addFlowButtonCompactWidth,
        height: isOpen ? 58 : 48,
        bottom: buttonBottom,
        paddingLeft: isOpen ? 16 : 18,
        paddingRight: isOpen ? 16 : 18,
        scale: isOpen && isPressed ? 0.98 : 1,
      }}
      transition={{
        left: buttonTransition,
        x: disableMotion ? instantTransition : pushTransition,
        y: buttonTransition,
        opacity: disableMotion ? { duration: 0 } : { duration: 0.16 },
        width: buttonTransition,
        height: buttonTransition,
        bottom: buttonTransition,
        paddingLeft: buttonTransition,
        paddingRight: buttonTransition,
        scale: disableMotion ? instantTransition : isOpen && isPressed ? touchDownTransition : touchUpTransition,
      }}
      onClick={onClick}
      style={{ pointerEvents: isPushed || isDismissing ? "none" : "auto", zIndex: isDismissing ? 130 : zIndex }}
      onPointerDown={() => setIsPressed(true)}
      onPointerUp={() => setIsPressed(false)}
      onPointerCancel={() => setIsPressed(false)}
      onPointerLeave={() => setIsPressed(false)}
    >
      <motion.span
        className="add-flow-button-icon-wrap"
        aria-hidden="true"
        animate={{ width: isOpen ? 0 : 24, opacity: isOpen ? 0 : 1 }}
        transition={compactContentTransition}
      >
        <img src="/assets/icon-add-floating.svg" alt="" className="floating-icon" />
      </motion.span>
      <span className="add-flow-button-label">
        <AnimatePresence mode="popLayout" initial={false}>
          {isLoading ? (
            <motion.span
              className="search-loading-dots"
              key="loading"
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4, transition: { duration: 0.05 } }}
            >
              {[0, 1, 2].map((dot) => (
                <motion.span
                  aria-hidden="true"
                  animate={{ scale: [0.72, 1.25, 0.72], opacity: [0.42, 1, 0.42] }}
                  transition={{
                    duration: 0.78,
                    repeat: Infinity,
                    ease: "easeInOut",
                    delay: dot * 0.12,
                  }}
                  key={dot}
                />
              ))}
            </motion.span>
          ) : (
            <motion.span
              key={isOpen ? `open-${openLabel}` : `compact-${compactLabel}`}
              initial={{ opacity: 0, y: isOpen ? 4 : -4 }}
              animate={{
                opacity: 1,
                y: 0,
                transition: labelTransition,
              }}
              exit={{ opacity: 0, y: -4, transition: labelExitTransition }}
            >
              {isOpen ? openLabel : compactLabel}
            </motion.span>
          )}
        </AnimatePresence>
      </span>
    </motion.button>
  );
}

function PersonRow({
  id,
  initial,
  name,
  badge,
  avatarColor,
  isSelf = false,
  onRemove,
  onToggleBadge,
}: {
  id: string;
  initial: string;
  name: string;
  badge?: "필수" | "선택";
  avatarColor: string;
  isSelf?: boolean;
  onRemove?: (id: string) => void;
  onToggleBadge?: (id: string) => void;
}) {
  return (
    <motion.div className="attendee-row" layout transition={attendeeHeightTransition}>
      <div className="person">
        <div className="avatar small" style={{ backgroundColor: avatarColor }}>{initial}</div>
        <strong>{name}</strong>
      </div>
      {badge && (
        <PressableButton
          className={`required-badge ${badge === "선택" ? "optional" : ""}`}
          type="button"
          aria-label={`${name} ${badge === "필수" ? "선택으로 변경" : "필수로 변경"}`}
          onClick={() => onToggleBadge?.(id)}
        >
          {badge}
        </PressableButton>
      )}
      <PressableButton
        className={`close-button ${isSelf ? "hidden-action" : ""}`}
        type="button"
        aria-label={`${name} 삭제`}
        aria-hidden={isSelf}
        tabIndex={isSelf ? -1 : 0}
        onClick={() => {
          if (!isSelf) onRemove?.(id);
        }}
      >
        <span aria-hidden="true" />
      </PressableButton>
    </motion.div>
  );
}

function AddFlowOverlay({
  view,
  isDimVisible,
  isSearchDismissing,
  isReturningToForm,
  isAttendeeSearchOpen,
  meetingTitle,
  attendeeQuery,
  attendees,
  pendingAttendeeColor,
  recommendationSummary,
  onBackdropClick,
  onAttendeeSearchClick,
  onMeetingTitleChange,
  onAttendeeQueryChange,
  onAddAttendee,
  onRemoveAttendee,
  onToggleAttendeeBadge,
  onOpenRecommendations,
}: {
  view: AddFlowView;
  isDimVisible: boolean;
  isSearchDismissing: boolean;
  isReturningToForm: boolean;
  isAttendeeSearchOpen: boolean;
  meetingTitle: string;
  attendeeQuery: string;
  attendees: Attendee[];
  pendingAttendeeColor: string;
  recommendationSummary: string;
  onBackdropClick: () => void;
  onAttendeeSearchClick: () => void;
  onMeetingTitleChange: (value: string) => void;
  onAttendeeQueryChange: (value: string) => void;
  onAddAttendee: (name: string) => void;
  onRemoveAttendee: (id: string) => void;
  onToggleAttendeeBadge: (id: string) => void;
  onOpenRecommendations: () => void;
}) {
  const overlayClassName = `add-flow-dim ${isDimVisible ? "" : "dim-off"} ${view === "recommendations" ? "settings-open" : ""} ${isSearchDismissing ? "dismissing" : ""}`;
  const trimmedAttendeeQuery = attendeeQuery.trim();
  const attendeeInitial = trimmedAttendeeQuery.charAt(0) || "";
  const addFlowItemInitial = isReturningToForm ? false : { y: addFlowInitialY, opacity: 0 };
  const addFlowItemAnimate = { y: 0, opacity: 1 };
  const addFlowItemExit = { y: addFlowInitialY, opacity: 0 };
  const addFlowInstantTransition = { duration: 0 } as const;
  const titleInitial = isReturningToForm
    ? { y: 0, opacity: 1, scale: 1.05 }
    : { y: addFlowInitialY, opacity: 0, scale: 1 };
  const titleAnimate = { y: 0, opacity: 1, scale: 1 };
  const titleTransition = isReturningToForm
    ? {
        y: addFlowInstantTransition,
        opacity: addFlowInstantTransition,
        scale: { type: "spring", stiffness: 520, damping: 12 },
      }
    : addFlowEntranceTransition(addFlowReverseStaggerDelay(0));
  const screenMotion = {
    form: {
      initial: { x: 0 },
      animate: { x: 0 },
      exit: { x: "-24%", opacity: 0.75 },
    },
  };

  return (
    <motion.section
      className={overlayClassName}
      aria-label="회의 일정 추가"
      initial={{ opacity: 1 }}
      animate={{ opacity: 1, pointerEvents: isSearchDismissing ? "none" : "auto" }}
      exit={{ opacity: 0, pointerEvents: "none" }}
      transition={{ duration: 0.16 }}
      onClick={view === "form" && !isSearchDismissing ? onBackdropClick : undefined}
    >
      <motion.div
        className="add-flow-gradient"
        initial={screenMotion.form.initial}
        animate={
          isSearchDismissing
            ? { x: 0, y: addFlowSearchDismissY, opacity: 0 }
            : view === "recommendations"
              ? { ...screenMotion.form.exit, y: 0 }
              : { ...screenMotion.form.animate, y: 0, opacity: 1 }
        }
        transition={pushTransition}
        style={{ pointerEvents: view === "form" && !isSearchDismissing ? "auto" : "none" }}
      >
            <motion.div className="add-flow-content" layout transition={attendeeHeightTransition} onClick={(event) => event.stopPropagation()}>
          <motion.div
            className="add-flow-title-row"
            layout
            initial={titleInitial}
            animate={titleAnimate}
            exit={addFlowItemExit}
            transition={titleTransition}
          >
            <input
              className="meeting-title-input"
              type="text"
              value={meetingTitle}
              placeholder="회의 이름 추가..."
              aria-label="회의 이름"
              onChange={(event) => onMeetingTitleChange(event.target.value)}
            />
            <PressableButton className="duration-button" type="button" aria-label={`회의 시간 ${meetingDurationLabel}`}>
              <span>{meetingDurationLabel}</span>
              <span className="chevron-down" aria-hidden="true" />
            </PressableButton>
          </motion.div>

          <motion.div className="add-flow-stack" layout transition={attendeeHeightTransition}>
            <motion.div
              className="add-card attendee-card"
              layout
              initial={addFlowItemInitial}
              animate={addFlowItemAnimate}
              exit={addFlowItemExit}
              transition={isReturningToForm ? addFlowInstantTransition : addFlowEntranceTransition(addFlowReverseStaggerDelay(1))}
            >
              <label className={`attendee-search ${isAttendeeSearchOpen ? "active" : ""}`} onClick={onAttendeeSearchClick}>
                <span className="search-icon" aria-hidden="true" />
                <input
                  type="text"
                  value={attendeeQuery}
                  placeholder="참석자 추가"
                  aria-label="참석자 검색"
                  autoFocus={isAttendeeSearchOpen}
                  enterKeyHint="done"
                  onFocus={onAttendeeSearchClick}
                  onChange={(event) => onAttendeeQueryChange(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key !== "Enter" || event.nativeEvent.isComposing) return;

                    event.preventDefault();
                    onAddAttendee(trimmedAttendeeQuery);
                  }}
                />
              </label>
              <div className="attendee-list-scroll">
                {trimmedAttendeeQuery && (
                  <>
                    <motion.button
                      className="attendee-row candidate-row"
                      type="button"
                      layout
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      whileTap={{ scale: 0.97 }}
                      transition={{
                        layout: attendeeHeightTransition,
                        opacity: candidateOpacityTransition,
                        scale: touchUpTransition,
                      }}
                      onClick={() => onAddAttendee(trimmedAttendeeQuery)}
                    >
                      <div className="person">
                        <div className="avatar small" style={{ backgroundColor: pendingAttendeeColor }}>{attendeeInitial}</div>
                        <strong>
                          <span>{trimmedAttendeeQuery}</span> 추가
                        </strong>
                      </div>
                    </motion.button>
                    <motion.div
                      className="attendee-divider"
                      layout
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      transition={{ layout: attendeeHeightTransition, opacity: candidateOpacityTransition }}
                    />
                  </>
                )}
                {attendees.map((attendee) => (
                  <PersonRow
                    id={attendee.id}
                    initial={attendee.name.charAt(0)}
                    name={attendee.name}
                    badge={attendee.badge}
                    avatarColor={attendee.avatarColor}
                    isSelf={attendee.isSelf}
                    onRemove={onRemoveAttendee}
                    onToggleBadge={onToggleAttendeeBadge}
                    key={attendee.id}
                  />
                ))}
              </div>
            </motion.div>

            <motion.div
              className="add-card options-card"
              layout
              initial={addFlowItemInitial}
              animate={addFlowItemAnimate}
              exit={addFlowItemExit}
              transition={isReturningToForm ? addFlowInstantTransition : addFlowEntranceTransition(addFlowReverseStaggerDelay(2))}
            >
              <PressableButton className="option-row" type="button" pressedScale={0.98} onClick={onOpenRecommendations}>
                <span>
                  <small>추천 제외/후순위</small>
                  <strong>{recommendationSummary}</strong>
                </span>
                <span className="chevron-right" aria-hidden="true" />
              </PressableButton>
              <PressableButton className="option-row" type="button" pressedScale={0.98}>
                <span>
                  <small>검색 범위</small>
                  <strong>7일</strong>
                </span>
                <span className="chevron-right" aria-hidden="true" />
              </PressableButton>
            </motion.div>

            <motion.div
              className="time-search-button-slot"
              aria-hidden="true"
              layout
              initial={addFlowItemInitial}
              animate={addFlowItemAnimate}
              exit={addFlowItemExit}
              transition={isReturningToForm ? addFlowInstantTransition : addFlowEntranceTransition(addFlowReverseStaggerDelay(3))}
            />
          </motion.div>

          <motion.div
            className="meeting-type-tabs"
            layout
            initial={addFlowItemInitial}
            animate={addFlowItemAnimate}
            exit={addFlowItemExit}
            transition={isReturningToForm ? addFlowInstantTransition : addFlowEntranceTransition(addFlowReverseStaggerDelay(4))}
          >
            {["일정/할 일", "회의 일정", "부재중"].map((tab) => (
              <PressableButton className={tab === "회의 일정" ? "selected" : ""} type="button" key={tab}>
                {tab}
              </PressableButton>
            ))}
          </motion.div>
            </motion.div>
      </motion.div>
    </motion.section>
  );
}

type RecommendationSetting = {
  id: string;
  title: string;
  subtitle?: string;
  checked: boolean;
  disabled?: boolean;
};

type CandidateStatus = "available" | "burden" | "unavailable";

type CandidatePerson = {
  id: string;
  initial: string;
  color?: string;
  status?: CandidateStatus;
};

type TimeCandidate = {
  id: string;
  label?: string;
  burdenReasons?: string;
  burdenIndexes?: number[];
  unavailableIndexes?: number[];
  dateText: string;
  extraText?: string;
};

type GroupedTimeCandidate = TimeCandidate & {
  alternatives: TimeCandidate[];
};

type DetailTimeInfo = {
  monthDay: string;
  weekday: string;
  start: string;
  end: string;
  startMinutes: number;
  endMinutes: number;
};

type DetailBusyEvent = {
  className: string;
  title: string;
  timeLabel: string;
  icon: "burden" | "unavailable";
  startMinutes: number;
  endMinutes: number;
  left?: number;
};

const excludeSettings: RecommendationSetting[] = [
  { id: "meal", title: "식사 시간", subtitle: "13시 - 14시", checked: false },
  { id: "travel", title: "외근 후 이동 시간", subtitle: "외근 전후 1시간", checked: true },
  { id: "off-hours", title: "출근 외 시간", checked: true },
  { id: "tentative", title: "확정하지 않은 회의 시간", checked: false },
];

const lowPrioritySettings: RecommendationSetting[] = [
  { id: "after-meal", title: "식사 이후", subtitle: "직후 30분", checked: false, disabled: true },
  { id: "field-day", title: "외근 많은 날", subtitle: "하루 3시간 이상", checked: false },
  { id: "between-meetings", title: "회의 사이", checked: false },
  { id: "meeting-heavy", title: "회의 많은 날", subtitle: "하루 5시간 이상", checked: false },
  { id: "after-work-start", title: "출근 직후", subtitle: "출근 이후 30분", checked: false },
  { id: "before-off", title: "퇴근 직전", subtitle: "퇴근 직전 30분", checked: false },
];

function SettingSection({
  title,
  description,
  settings,
  values,
  onToggle,
}: {
  title: string;
  description: string;
  settings: RecommendationSetting[];
  values: Record<string, boolean>;
  onToggle: (id: string) => void;
}) {
  return (
    <section className="settings-section">
      <div className="settings-section-header">
        <strong>{title}</strong>
        <span>{description}</span>
      </div>
      <div className="settings-card">
        {settings.map((setting) => {
          const isChecked = values[setting.id] ?? setting.checked;

          return (
            <div
              className={`setting-row ${setting.disabled ? "disabled" : ""}`}
              key={setting.id}
            >
              <PressableButton
                className="setting-copy-button"
                type="button"
                pressedScale={0.98}
                disabled={setting.disabled}
                onClick={() => onToggle(setting.id)}
              >
                <span className="setting-copy">
                  <strong>{setting.title}</strong>
                  {setting.subtitle && <small>{setting.subtitle}</small>}
                </span>
              </PressableButton>
              <PressableButton
                className="setting-switch-button"
                type="button"
                pressedScale={0.98}
                disabled={setting.disabled}
                role="switch"
                aria-checked={isChecked}
                aria-label={`${setting.title} ${isChecked ? "끄기" : "켜기"}`}
                onClick={() => onToggle(setting.id)}
              >
                <span className={`setting-switch ${isChecked ? "on" : ""}`} aria-hidden="true">
                  <span />
                </span>
              </PressableButton>
            </div>
          );
        })}
      </div>
    </section>
  );
}

function RecommendationSettingsScreen({
  values,
  onBack,
  onToggle,
}: {
  values: Record<string, boolean>;
  onBack: () => void;
  onToggle: (id: string) => void;
}) {
  return (
    <>
      <div className="settings-top">
        <StatusBar />
        <nav className="settings-nav" aria-label="추천 제외/후순위 설정">
          <PressableButton className="settings-back-button" type="button" aria-label="뒤로" onClick={onBack}>
            <span aria-hidden="true" />
          </PressableButton>
          <h1>추천 제외/후순위</h1>
          <div className="settings-nav-spacer" aria-hidden="true" />
        </nav>
      </div>
      <main className="settings-body">
        <SettingSection
          title="제외"
          description="추천에서 제외해요"
          settings={excludeSettings}
          values={values}
          onToggle={onToggle}
        />
        <SettingSection
          title="후순위"
          description="필수 참석자의 부담 시간을 후순위로 추천해요"
          settings={lowPrioritySettings}
          values={values}
          onToggle={onToggle}
        />
      </main>
    </>
  );
}

function createInitialRecommendationValues() {
  return [...excludeSettings, ...lowPrioritySettings].reduce<Record<string, boolean>>((values, setting) => {
    values[setting.id] = setting.checked;
    return values;
  }, {});
}

function createRecommendationSummary(values: Record<string, boolean>) {
  const selectedSettings = [...excludeSettings, ...lowPrioritySettings].filter((setting) => values[setting.id]);

  if (selectedSettings.length === 0) return "선택 없음";

  const visibleNames = selectedSettings.slice(0, 2).map((setting) => setting.title);
  const hiddenCount = selectedSettings.length - visibleNames.length;

  return hiddenCount > 0 ? `${visibleNames.join(", ")} 외 ${hiddenCount}개` : visibleNames.join(", ");
}

const timeCandidates: TimeCandidate[] = [
  {
    id: "best",
    burdenReasons: "회의 많은 날",
    burdenIndexes: [2],
    unavailableIndexes: [0],
    dateText: "7월 12일 화요일 15:00 - 16:00",
    extraText: "외 3개",
  },
  {
    id: "most",
    burdenReasons: "외근 많은 날, 회의 사이",
    burdenIndexes: [2, 3],
    dateText: "7월 14일 목요일 15:00 - 16:00",
    extraText: "외 2개",
  },
  {
    id: "fastest",
    burdenReasons: "퇴근 직전",
    burdenIndexes: [2],
    unavailableIndexes: [0, 1],
    dateText: "7월 12일 화요일 15:00 - 16:00",
  },
  {
    id: "between",
    burdenReasons: "회의 사이",
    burdenIndexes: [3],
    unavailableIndexes: [4],
    dateText: "7월 15일 금요일 15:00 - 16:00",
  },
  {
    id: "morning-1",
    burdenReasons: "출근 직후",
    burdenIndexes: [1],
    unavailableIndexes: [5],
    dateText: "7월 13일 수요일 10:00 - 11:00",
  },
  {
    id: "lunch-safe",
    burdenReasons: "외근 후 이동 시간",
    burdenIndexes: [2, 4],
    dateText: "7월 13일 수요일 14:00 - 15:00",
    extraText: "외 1개",
  },
  {
    id: "late-1",
    unavailableIndexes: [0, 5],
    dateText: "7월 13일 수요일 17:00 - 18:00",
  },
  {
    id: "morning-2",
    burdenReasons: "회의 많은 날",
    burdenIndexes: [0, 2, 5],
    dateText: "7월 14일 목요일 11:00 - 12:00",
  },
  {
    id: "afternoon-2",
    unavailableIndexes: [3],
    dateText: "7월 14일 목요일 16:00 - 17:00",
    extraText: "외 1개",
  },
  {
    id: "friday-early",
    burdenReasons: "식사 직후",
    burdenIndexes: [1, 4],
    unavailableIndexes: [5],
    dateText: "7월 15일 금요일 13:30 - 14:30",
  },
  {
    id: "friday-mid",
    unavailableIndexes: [2, 4],
    dateText: "7월 15일 금요일 15:00 - 16:00",
  },
  {
    id: "next-monday",
    burdenReasons: "외근 많은 날",
    burdenIndexes: [0, 5],
    dateText: "7월 18일 월요일 10:00 - 11:00",
    extraText: "외 2개",
  },
  {
    id: "next-monday-late",
    unavailableIndexes: [1],
    dateText: "7월 18일 월요일 16:00 - 17:00",
  },
  {
    id: "next-tuesday",
    burdenReasons: "회의 사이",
    burdenIndexes: [3, 4],
    unavailableIndexes: [0],
    dateText: "7월 19일 화요일 11:00 - 12:00",
  },
  {
    id: "last-option",
    burdenReasons: "퇴근 직전",
    burdenIndexes: [2, 5],
    unavailableIndexes: [1, 4],
    dateText: "7월 20일 수요일 17:00 - 18:00",
  },
];

function getCandidateLabel(possibleCount: number, burdenCount: number) {
  if (possibleCount === 5 && burdenCount === 1) return "최적";
  if (possibleCount === 6 && burdenCount === 2) return "최다 참석";
  if (possibleCount === 4 && burdenCount === 1) return "가장 빠른";

  return undefined;
}

const burdenReasonFallbacks = [
  "회의 많은 날",
  "외근 많은 날",
  "회의 사이",
  "출근 직후",
  "퇴근 직전",
];
const burdenReasonLabels = [
  "외근 많은 날",
  "회의 사이",
  "회의 많은 날",
  "출근 직후",
  "퇴근 직전",
] as const;

function isBurdenReasonLabel(reason: string) {
  return burdenReasonLabels.some((label) => reason.includes(label));
}

function getBurdenReasonText(candidate: TimeCandidate, burdenCount: number) {
  return getBurdenReasonList(candidate, burdenCount).join(", ");
}

function CandidateAvatar({ person }: { person: CandidatePerson }) {
  return (
    <span className="result-avatar" style={person.color ? { backgroundColor: person.color } : undefined}>
      {person.initial}
      {person.status && person.status !== "available" && (
        <span className={`result-avatar-status ${person.status}`} aria-hidden="true">
          {person.status === "burden" ? "!" : ""}
        </span>
      )}
    </span>
  );
}

function mapAttendeesToCandidatePeople(attendees: Attendee[], candidate: TimeCandidate) {
  const statusByIndex = new Map<number, CandidateStatus>();

  candidate.burdenIndexes?.forEach((index) => statusByIndex.set(index, "burden"));
  candidate.unavailableIndexes?.forEach((index) => statusByIndex.set(index, "unavailable"));

  const mappedPeople = attendees.map<{ attendee: Attendee; person: CandidatePerson }>((attendee, index) => {
    const candidateStatus = statusByIndex.get(index);
    const status =
      (attendee.badge === "필수" && candidateStatus === "unavailable") ||
      (attendee.badge === "선택" && candidateStatus === "burden")
        ? undefined
        : candidateStatus;

    return {
      attendee,
      person: {
        id: attendee.id,
        initial: attendee.name.charAt(0),
        color: attendee.avatarColor,
        status,
      },
    };
  });
  const people = mappedPeople.map(({ person }) => person);

  return {
    required: mappedPeople.filter(({ attendee }) => attendee.badge === "필수").map(({ person }) => person),
    optional: mappedPeople.filter(({ attendee }) => attendee.badge === "선택").map(({ person }) => person),
    burdenCount: people.filter((person) => person.status === "burden").length,
    possibleCount: people.filter((person) => person.status !== "unavailable").length,
  };
}

function applyCandidatePolicy(attendees: Attendee[], candidate: TimeCandidate): TimeCandidate {
  const unavailableIndexes = candidate.unavailableIndexes?.filter((index) => attendees[index]?.badge === "선택");
  const unavailableIndexSet = new Set(unavailableIndexes ?? []);
  const burdenIndexes = candidate.burdenIndexes?.filter(
    (index) => attendees[index]?.badge === "필수" && !unavailableIndexSet.has(index),
  );

  return {
    ...candidate,
    unavailableIndexes: unavailableIndexes && unavailableIndexes.length > 0 ? unavailableIndexes : undefined,
    burdenIndexes: burdenIndexes && burdenIndexes.length > 0 ? burdenIndexes : undefined,
    burdenReasons: burdenIndexes && burdenIndexes.length > 0 ? candidate.burdenReasons : undefined,
  };
}

function groupTimeCandidatesByAvailability(attendees: Attendee[]): GroupedTimeCandidate[] {
  const groupedCandidates = new Map<string, { candidate: TimeCandidate; alternatives: TimeCandidate[] }>();

  for (const rawCandidate of timeCandidates) {
    const candidate = applyCandidatePolicy(attendees, rawCandidate);
    const { burdenCount, possibleCount } = mapAttendeesToCandidatePeople(attendees, candidate);

    if (attendees.length >= 6 && possibleCount === attendees.length && burdenCount === 0) {
      continue;
    }

    const groupKey = `${possibleCount}-${burdenCount}`;
    const group = groupedCandidates.get(groupKey);

    if (group) {
      group.alternatives.push(candidate);
      continue;
    }

    groupedCandidates.set(groupKey, {
      candidate: { ...candidate, label: getCandidateLabel(possibleCount, burdenCount), extraText: undefined },
      alternatives: [],
    });
  }

  return Array.from(groupedCandidates.values()).map(({ candidate, alternatives }) => ({
    ...candidate,
    alternatives,
    extraText: alternatives.length > 0 ? `외 ${alternatives.length}개` : undefined,
  }));
}

function parseCandidateDateText(dateText: string): DetailTimeInfo {
  const match = dateText.match(/^(\d+)월\s+(\d+)일\s+(\S+)\s+(\d{1,2}):(\d{2})\s+-\s+(\d{1,2}):(\d{2})/);

  if (!match) {
    return {
      monthDay: "7/12",
      weekday: "화요일",
      start: "15:00",
      end: "16:00",
      startMinutes: 15 * 60,
      endMinutes: 16 * 60,
    };
  }

  const [, month, day, weekday, startHour, startMinute, endHour, endMinute] = match;
  const start = `${startHour.padStart(2, "0")}:${startMinute}`;
  const end = `${endHour.padStart(2, "0")}:${endMinute}`;

  return {
    monthDay: `${Number(month)}/${Number(day)}`,
    weekday,
    start,
    end,
    startMinutes: Number(startHour) * 60 + Number(startMinute),
    endMinutes: Number(endHour) * 60 + Number(endMinute),
  };
}

function formatCompactTime(start: string, end: string) {
  return `${start} - ${end}`;
}

const weekdayShortLabels = ["일", "월", "화", "수", "목", "금", "토"] as const;

function shiftWeekdayLabel(weekday: string, offset: number) {
  const shortWeekday = weekday.slice(0, 1);
  const currentIndex = weekdayShortLabels.findIndex((label) => label === shortWeekday);
  if (currentIndex < 0) return shortWeekday;

  return weekdayShortLabels[(currentIndex + offset + weekdayShortLabels.length) % weekdayShortLabels.length];
}

function createHomeDayHeadersFromCandidate(timeInfo: DetailTimeInfo): DayHeader[] {
  const [, rawDay] = timeInfo.monthDay.split("/");
  const dayNumber = Number(rawDay);

  if (!Number.isFinite(dayNumber)) return defaultDayHeaders;

  return [-2, -1, 0].map((offset) => ({
    weekday: shiftWeekdayLabel(timeInfo.weekday, offset),
    date: String(dayNumber + offset),
  }));
}

function getHomeEventTop(startMinutes: number) {
  return calendarOffsetTop + (startMinutes / 60 - initialVisibleHour) * hourRowHeight;
}

function getHomeEventHeight(startMinutes: number, endMinutes: number) {
  return Math.max(26, ((endMinutes - startMinutes) / 60) * hourRowHeight - 2);
}

function detailTimelineEventStyle(startMinutes: number, endMinutes: number): React.CSSProperties {
  return {
    top: detailTimelineTopPadding + detailTimelineLineTop + Math.max(0, startMinutes - detailTimelineStartHour * 60),
    height: Math.max(30, endMinutes - startMinutes),
  };
}

function detailFocusColumnLeft(focusIndex: number) {
  const focusGroupLeft =
    detailDayDateWidth +
    detailDayStripGap +
    detailAvailableGroupWidth +
    detailGroupGap +
    focusIndex * (detailFocusGroupWidth + detailGroupGap);

  return focusGroupLeft + (detailFocusGroupWidth - detailBusyEventWidth) / 2;
}

function detailTime(hour: number, minute = 0) {
  return hour * 60 + minute;
}

function formatDetailHourLabel(hour: number) {
  return hour === 24 ? "00시" : `${hour}시`;
}

function doTimeRangesOverlap(startA: number, endA: number, startB: number, endB: number) {
  return startA < endB && startB < endA;
}

function formatDetailTimePoint(minutes: number) {
  const hour = Math.floor(minutes / 60);
  const minute = minutes % 60;

  return minute === 0 ? `${hour}시` : `${hour}시 ${String(minute).padStart(2, "0")}분`;
}

function formatDetailTimeRange(startMinutes: number, endMinutes: number) {
  return `${formatDetailTimePoint(startMinutes)}-${formatDetailTimePoint(endMinutes)}`;
}

function layoutDetailBusyEvents(events: DetailBusyEvent[]) {
  const placedEvents: DetailBusyEvent[] = [];
  const minimumGap = detailBusyEventWidth + detailBusyEventGap;

  for (const event of [...events].sort((eventA, eventB) => eventA.startMinutes - eventB.startMinutes || (eventA.left ?? 0) - (eventB.left ?? 0))) {
    let left = event.left ?? detailFocusColumnLeft(0);

    let hasCollision = true;
    while (hasCollision) {
      hasCollision = placedEvents.some(
        (placedEvent) =>
          doTimeRangesOverlap(event.startMinutes, event.endMinutes, placedEvent.startMinutes, placedEvent.endMinutes) &&
          Math.abs(left - (placedEvent.left ?? 0)) < minimumGap,
      );

      if (hasCollision) {
        left += minimumGap;
      }
    }

    placedEvents.push({ ...event, left });
  }

  return placedEvents.sort((eventA, eventB) => eventA.startMinutes - eventB.startMinutes || (eventA.left ?? 0) - (eventB.left ?? 0));
}

function avoidCandidateTime(startMinutes: number, endMinutes: number, candidateStart: number, candidateEnd: number) {
  if (!doTimeRangesOverlap(startMinutes, endMinutes, candidateStart, candidateEnd)) {
    return { startMinutes, endMinutes };
  }

  const duration = endMinutes - startMinutes;
  const beforeStart = Math.max(detailTime(1), candidateStart - duration - 60);
  const beforeEnd = beforeStart + duration;

  if (!doTimeRangesOverlap(beforeStart, beforeEnd, candidateStart, candidateEnd)) {
    return { startMinutes: beforeStart, endMinutes: beforeEnd };
  }

  const afterStart = Math.min(detailTime(23) - duration, candidateEnd + 60);

  return { startMinutes: afterStart, endMinutes: afterStart + duration };
}

function makeBurdenEvent(title: string, startMinutes: number, endMinutes: number, candidateStart: number, candidateEnd: number): DetailBusyEvent {
  const duration = Math.max(30, endMinutes - startMinutes);
  const minStart = detailTime(1);
  const maxStart = detailTime(24) - duration;
  const clampedStart = Math.min(Math.max(startMinutes, minStart), maxStart);
  const adjustedRange = avoidCandidateTime(clampedStart, clampedStart + duration, candidateStart, candidateEnd);

  return {
    className: "yellow",
    title,
    timeLabel: formatDetailTimePoint(adjustedRange.startMinutes),
    icon: "burden",
    startMinutes: adjustedRange.startMinutes,
    endMinutes: adjustedRange.endMinutes,
  };
}

function makeFixedBurdenEvent(title: string, startMinutes: number, endMinutes: number): DetailBusyEvent {
  return {
    className: "yellow",
    title,
    timeLabel: formatDetailTimePoint(startMinutes),
    icon: "burden",
    startMinutes,
    endMinutes,
  };
}

function getNonOverlappingBurdenEvents(
  slots: Array<{ title: string; startMinutes: number; endMinutes: number }>,
  candidateStart: number,
  candidateEnd: number,
  count: number,
) {
  const selectedEvents: DetailBusyEvent[] = [];

  for (const slot of slots) {
    const overlapsCandidate = doTimeRangesOverlap(slot.startMinutes, slot.endMinutes, candidateStart, candidateEnd);
    const overlapsSelected = selectedEvents.some((event) => doTimeRangesOverlap(slot.startMinutes, slot.endMinutes, event.startMinutes, event.endMinutes));

    if (!overlapsCandidate && !overlapsSelected) {
      selectedEvents.push(makeFixedBurdenEvent(slot.title, slot.startMinutes, slot.endMinutes));
    }

    if (selectedEvents.length >= count) break;
  }

  return selectedEvents;
}

function getBurdenTimelineEvents(reason: string, candidateStart: number, candidateEnd: number) {
  if (reason.includes("식사")) {
    const mealEnd = candidateStart >= detailTime(14) ? detailTime(14) : Math.min(detailTime(14), candidateEnd + 60);
    return [makeBurdenEvent("식사 시간", mealEnd - 60, mealEnd, candidateStart, candidateEnd)];
  }

  if (reason.includes("외근 많은")) {
    const fieldDuration = 5 * 60;
    const afterStart = candidateEnd + 60;
    const canPlaceAfter = afterStart + fieldDuration <= detailTime(23);
    const fieldStart = canPlaceAfter ? afterStart : candidateStart - 60 - fieldDuration;

    return [makeBurdenEvent("외근", fieldStart, fieldStart + fieldDuration, candidateStart, candidateEnd)];
  }

  if (reason.includes("외근")) {
    const fieldDuration = 2 * 60;
    const afterStart = candidateEnd + 60;
    const canPlaceAfter = afterStart + fieldDuration <= detailTime(23);
    const fieldStart = canPlaceAfter ? afterStart : candidateStart - 60 - fieldDuration;

    return [makeBurdenEvent("외근", fieldStart, fieldStart + fieldDuration, candidateStart, candidateEnd)];
  }

  if (reason.includes("출근")) {
    return [makeBurdenEvent("출근", detailTime(9), detailTime(9, 30), candidateStart, candidateEnd)];
  }

  if (reason.includes("퇴근")) {
    const leaveStart = candidateEnd <= detailTime(17) ? detailTime(17, 30) : Math.max(candidateEnd + 30, detailTime(18));

    return [makeBurdenEvent("퇴근 직전", leaveStart, leaveStart + 60, candidateStart, candidateEnd)];
  }

  if (reason.includes("회의 많은 날")) {
    return getNonOverlappingBurdenEvents(
      [
        { title: "회의", startMinutes: detailTime(8), endMinutes: detailTime(9) },
        { title: "회의", startMinutes: detailTime(9, 30), endMinutes: detailTime(10, 30) },
        { title: "회의", startMinutes: detailTime(12, 30), endMinutes: detailTime(13, 30) },
        { title: "회의", startMinutes: detailTime(14), endMinutes: detailTime(15) },
        { title: "회의", startMinutes: detailTime(16), endMinutes: detailTime(17) },
        { title: "회의", startMinutes: detailTime(18), endMinutes: detailTime(19) },
        { title: "회의", startMinutes: detailTime(20), endMinutes: detailTime(21) },
      ],
      candidateStart,
      candidateEnd,
      5,
    );
  }

  if (reason.includes("회의 사이")) {
    return [
      makeBurdenEvent("회의", candidateStart - 60, candidateStart, candidateStart, candidateEnd),
      makeBurdenEvent("회의", candidateEnd, candidateEnd + 60, candidateStart, candidateEnd),
    ];
  }

  return [makeBurdenEvent(reason, detailTime(17), detailTime(18, 30), candidateStart, candidateEnd)];
}

function getBurdenReasonList(candidate: TimeCandidate, burdenCount: number) {
  if (burdenCount <= 0) return [];

  const reasons = (candidate.burdenReasons ?? "")
    .split(",")
    .map((reason) => reason.trim())
    .filter((reason) => reason && isBurdenReasonLabel(reason));

  for (const fallback of burdenReasonFallbacks) {
    if (reasons.length >= burdenCount) break;
    if (!reasons.includes(fallback)) reasons.push(fallback);
  }

  while (reasons.length < burdenCount) {
    reasons.push(`부담 시간 ${reasons.length + 1}`);
  }

  return reasons.slice(0, burdenCount);
}

function formatDetailFocusReason(reason: string) {
  if (reason.includes("외근 많은")) return "외근 많음";
  if (reason.includes("외근 후")) return "외근 이동";
  if (reason.includes("회의 많은")) return "회의 많음";

  return reason;
}

function CandidateGroup({ people }: { people: CandidatePerson[] }) {
  return (
    <div className="candidate-people-group">
      {people.map((person) => (
        <CandidateAvatar person={person} key={person.id} />
      ))}
    </div>
  );
}

function TimeCandidateCard({
  attendees,
  candidate,
  index,
  onSelect,
}: {
  attendees: Attendee[];
  candidate: GroupedTimeCandidate;
  index: number;
  onSelect: (candidate: GroupedTimeCandidate) => void;
}) {
  const { required, optional, burdenCount, possibleCount } = mapAttendeesToCandidatePeople(attendees, candidate);
  const [isExpanded, setIsExpanded] = React.useState(false);
  const [isCardPressed, setIsCardPressed] = React.useState(false);
  const hasAlternatives = candidate.alternatives.length > 0;
  const burdenReasonText = getBurdenReasonText(candidate, burdenCount);
  const expandedTimesHeight =
    candidate.alternatives.length * candidateDateLineHeight +
    Math.max(0, candidate.alternatives.length - 1) * candidateDateLineGap;
  const pressCard = (event: React.PointerEvent<HTMLElement>) => {
    if (event.target instanceof Element && event.target.closest("button")) return;

    setIsCardPressed(true);
  };

  return (
    <motion.div
      className="time-candidate-card-motion"
      initial={{ y: resultCardInitialY, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      transition={{
        y: { ...addFlowTransition, delay: index * resultCardStaggerDelay },
        opacity: { ...addFlowTransition, delay: index * resultCardStaggerDelay },
      }}
    >
      <motion.section
        className="time-candidate-card"
        animate={{
          scale: isCardPressed ? 0.98 : 1,
          backgroundColor: isCardPressed ? "#f7f8f9" : "#ffffff",
        }}
        transition={{
          scale: isCardPressed ? touchDownTransition : touchUpTransition,
          backgroundColor: { duration: 0.12 },
        }}
      onPointerDown={pressCard}
      onPointerUp={() => setIsCardPressed(false)}
      onPointerCancel={() => setIsCardPressed(false)}
      onPointerLeave={() => setIsCardPressed(false)}
      onClick={(event) => {
        if (event.target instanceof Element && event.target.closest("button")) return;
        onSelect(candidate);
      }}
    >
      <div className="time-candidate-copy">
        {candidate.label && <span className="candidate-label">{candidate.label}</span>}
        <strong>{possibleCount}명 가능</strong>
        <p>
          <b className={burdenCount > 0 ? "has-burden" : undefined}>부담 {burdenCount}명</b>
          {burdenReasonText && <span>{burdenReasonText}</span>}
        </p>
      </div>
      <div className="candidate-people-row">
        <CandidateGroup people={required} />
        {optional.length > 0 && (
          <>
            <span className="candidate-divider" aria-hidden="true" />
            <CandidateGroup people={optional} />
          </>
        )}
      </div>
      <PressableButton
        className={`candidate-date-group ${hasAlternatives ? "expandable" : ""}`}
        type="button"
        pressedScale={hasAlternatives ? 0.98 : 1}
        aria-expanded={hasAlternatives ? isExpanded : undefined}
        onClick={() => {
          if (hasAlternatives) setIsExpanded((current) => !current);
        }}
      >
        <span className="candidate-date-quote" aria-hidden="true" />
        <span className="candidate-date-lines">
          <span className="candidate-date-line">
            {candidate.dateText}
            {candidate.extraText && !isExpanded && <strong> {candidate.extraText}</strong>}
          </span>
          <AnimatePresence initial={false}>
            {hasAlternatives && isExpanded && (
              <motion.span
                className="candidate-expanded-times"
                initial={{ height: 0, opacity: 0 }}
                animate={{ height: expandedTimesHeight, opacity: 1 }}
                exit={{ height: 0, opacity: 0 }}
                transition={{
                  height: attendeeHeightTransition,
                  opacity: { duration: 0.12 },
                }}
              >
                {candidate.alternatives.map((alternative) => (
                  <span className="candidate-date-line" key={alternative.id}>
                    {alternative.dateText}
                  </span>
                ))}
              </motion.span>
            )}
          </AnimatePresence>
        </span>
        {hasAlternatives && <span className={`date-expand-icon ${isExpanded ? "expanded" : ""}`} aria-hidden="true" />}
      </PressableButton>
      <PressableButton className="confirm-now-button" type="button" pressedScale={0.98}>
        바로 확정
      </PressableButton>
      </motion.section>
    </motion.div>
  );
}

function DetailAvatarGroup({ people }: { people: CandidatePerson[] }) {
  return (
    <div className="detail-avatar-group">
      {people.map((person) => (
        <CandidateAvatar person={person} key={person.id} />
      ))}
    </div>
  );
}

function TimeCandidateDetailScreen({
  attendees,
  candidate,
  candidates,
  durationLabel,
  meetingTitle,
  onBack,
  onConfirm,
}: {
  attendees: Attendee[];
  candidate: GroupedTimeCandidate;
  candidates: GroupedTimeCandidate[];
  durationLabel: string;
  meetingTitle: string;
  onBack: () => void;
  onConfirm: (candidate: GroupedTimeCandidate) => void;
}) {
  const detailCalendarRef = React.useRef<HTMLDivElement>(null);
  const detailChipStripRef = React.useRef<HTMLDivElement>(null);
  const detailDayGroupsRef = React.useRef<HTMLDivElement>(null);
  const detailHorizontalSyncRef = React.useRef<"calendar" | "groups" | null>(null);
  const detailSheetDidDragRef = React.useRef(false);
  const detailSheetDragControls = useDragControls();
  const [isDetailSheetExpanded, setIsDetailSheetExpanded] = React.useState(false);
  const [detailCalendarScrollTop, setDetailCalendarScrollTop] = React.useState(0);
  const [meetingDescription, setMeetingDescription] = React.useState("");
  const [isConfirmingToHome, setIsConfirmingToHome] = React.useState(false);
  const [isConfirmButtonPressed, setIsConfirmButtonPressed] = React.useState(false);
  const confirmCloseTimerRef = React.useRef<number | null>(null);
  const viewportWidth = useViewportWidth();
  const viewportHeight = useViewportHeight();
  const detailSheetExpandedTop = Math.round(viewportHeight * detailSheetExpandedTopRatio);
  const [activeDetailCandidateId, setActiveDetailCandidateId] = React.useState(candidate.id);
  const [chipCandidates, setChipCandidates] = React.useState<GroupedTimeCandidate[]>(() => {
    const activeIndex = candidates.findIndex((chipCandidate) => chipCandidate.id === candidate.id);
    if (activeIndex <= 0) return candidates;

    return [candidates[activeIndex], ...candidates.slice(0, activeIndex), ...candidates.slice(activeIndex + 1)];
  });
  const activeDetailCandidate = chipCandidates.find((chipCandidate) => chipCandidate.id === activeDetailCandidateId) ?? chipCandidates[0];
  const { required, optional, burdenCount, possibleCount } = mapAttendeesToCandidatePeople(attendees, activeDetailCandidate);
  const timeInfo = parseCandidateDateText(activeDetailCandidate.dateText);
  const burdenReasonText = getBurdenReasonText(activeDetailCandidate, burdenCount);
  const burdenText = burdenReasonText ? ` ${burdenReasonText}` : "";
  const detailHours = Array.from({ length: 24 }, (_, index) => detailTimelineStartHour + index);
  const allDetailPeople = [...required, ...optional];
  const availablePeople = allDetailPeople.filter((person) => !person.status);
  const burdenPeople = allDetailPeople.filter((person) => person.status === "burden");
  const unavailablePeople = allDetailPeople.filter((person) => person.status === "unavailable");
  const focusPeople = [...burdenPeople, ...unavailablePeople];
  const [focusedDetailPersonId, setFocusedDetailPersonId] = React.useState(focusPeople[0]?.id ?? "");
  const focusedDetailPerson = focusPeople.find((person) => person.id === focusedDetailPersonId) ?? focusPeople[0];
  const activeBurdenAttendeeIndexes = (activeDetailCandidate.burdenIndexes ?? []).filter(
    (attendeeIndex) =>
      attendees[attendeeIndex]?.badge !== "선택" && !(activeDetailCandidate.unavailableIndexes ?? []).includes(attendeeIndex),
  );
  const detailBusyEvents = focusPeople.flatMap<DetailBusyEvent>((person, focusIndex) => {
    const left = detailFocusColumnLeft(focusIndex);

    if (person.status === "unavailable") {
      return [
        {
          className: "red",
          title: "커피챗",
          timeLabel: formatDetailTimePoint(timeInfo.startMinutes),
          icon: "unavailable",
          startMinutes: timeInfo.startMinutes,
          endMinutes: timeInfo.endMinutes,
          left,
        },
      ];
    }

    if (person.status !== "burden") return [];

    const personIndex = attendees.findIndex((attendee) => attendee.id === person.id);
    const burdenIndex = personIndex >= 0 ? activeBurdenAttendeeIndexes.indexOf(personIndex) : -1;
    const burdenReason = getBurdenReasonList(activeDetailCandidate, burdenCount)[Math.max(0, burdenIndex)] ?? "회의 많은 날";

    return getBurdenTimelineEvents(burdenReason, timeInfo.startMinutes, timeInfo.endMinutes).map((event) => ({
      ...event,
      left,
    }));
  });
  const detailContentWidth = Math.max(
    viewportWidth,
    detailFocusColumnLeft(Math.max(0, focusPeople.length - 1)) + detailBusyEventWidth + 44,
    detailSuggestedEventLeft + detailSuggestedEventWidth + 24,
    ...detailBusyEvents.map((event) => (event.left ?? 0) + detailBusyEventWidth + 24),
  );

  React.useEffect(() => {
    return () => {
      if (confirmCloseTimerRef.current !== null) {
        window.clearTimeout(confirmCloseTimerRef.current);
      }
    };
  }, []);

  const confirmSelectedTime = React.useCallback(() => {
    if (isConfirmingToHome) return;

    setIsConfirmingToHome(true);
    confirmCloseTimerRef.current = window.setTimeout(() => {
      confirmCloseTimerRef.current = null;
      onConfirm(activeDetailCandidate);
    }, 360);
  }, [activeDetailCandidate, isConfirmingToHome, onConfirm]);

  React.useEffect(() => {
    setChipCandidates((currentChipCandidates) => {
      const nextCandidateById = new Map(candidates.map((chipCandidate) => [chipCandidate.id, chipCandidate]));
      const preservedCandidates = currentChipCandidates
        .map((chipCandidate) => nextCandidateById.get(chipCandidate.id))
        .filter((chipCandidate): chipCandidate is GroupedTimeCandidate => Boolean(chipCandidate));
      const appendedCandidates = candidates.filter(
        (chipCandidate) => !preservedCandidates.some((preservedCandidate) => preservedCandidate.id === chipCandidate.id),
      );

      return [...preservedCandidates, ...appendedCandidates];
    });
  }, [candidates]);

  React.useEffect(() => {
    if (!chipCandidates.some((chipCandidate) => chipCandidate.id === activeDetailCandidateId) && chipCandidates[0]) {
      setActiveDetailCandidateId(chipCandidates[0].id);
    }
  }, [activeDetailCandidateId, chipCandidates]);

  React.useEffect(() => {
    if (focusPeople.length === 0) {
      if (focusedDetailPersonId) setFocusedDetailPersonId("");
      return;
    }

    if (!focusPeople.some((person) => person.id === focusedDetailPersonId)) {
      setFocusedDetailPersonId(focusPeople[0].id);
    }
  }, [focusedDetailPersonId, focusPeople]);

  React.useEffect(() => {
    const selectedHourOffset = timeInfo.startMinutes - detailTimelineStartHour * 60;
    const targetScrollTop = Math.max(0, detailTimelineTopPadding + selectedHourOffset - detailTimelineBottomPadding / 2);

    detailCalendarRef.current?.scrollTo({ top: targetScrollTop });
  }, [timeInfo.startMinutes]);

  const syncDetailHorizontalScroll = (source: "calendar" | "groups", scrollLeft: number) => {
    if (detailHorizontalSyncRef.current && detailHorizontalSyncRef.current !== source) return;

    detailHorizontalSyncRef.current = source;

    const target = source === "calendar" ? detailDayGroupsRef.current : detailCalendarRef.current;
    if (target && Math.abs(target.scrollLeft - scrollLeft) > 0.5) {
      target.scrollLeft = scrollLeft;
    }

    requestAnimationFrame(() => {
      if (detailHorizontalSyncRef.current === source) {
        detailHorizontalSyncRef.current = null;
      }
    });
  };

  return (
    <div className="time-detail-screen">
      <div
        className="time-detail-calendar"
        ref={detailCalendarRef}
        aria-hidden="true"
        onScroll={(event) => {
          setDetailCalendarScrollTop(event.currentTarget.scrollTop);
          syncDetailHorizontalScroll("calendar", event.currentTarget.scrollLeft);
        }}
      >
        <div className="detail-time-axis-bg" aria-hidden="true" />
        <div className="detail-hour-label-layer" style={{ transform: `translateY(${-detailCalendarScrollTop}px)` }}>
          {detailHours.map((hour, index) => (
            <span
              className={`detail-hour-label ${
                hour === Number(timeInfo.start.split(":")[0]) || hour === Number(timeInfo.end.split(":")[0]) ? "active" : ""
              }`}
              style={{ top: detailTimelineTopPadding + 47 + index * 60 }}
              key={hour}
            >
              {formatDetailHourLabel(hour)}
            </span>
          ))}
        </div>
        <div className="time-detail-grid" style={{ minWidth: detailContentWidth }}>
          {detailHours.map((hour, index) => (
            <React.Fragment key={hour}>
              <span className="detail-grid-line" style={{ top: detailTimelineTopPadding + detailTimelineLineTop + index * 60 }} />
            </React.Fragment>
          ))}
          <span
            className="detail-selected-time-band"
            style={detailTimelineEventStyle(timeInfo.startMinutes, timeInfo.endMinutes)}
          />
          <span
            className="detail-suggested-event"
            style={{
              ...detailTimelineEventStyle(timeInfo.startMinutes, timeInfo.endMinutes),
              left: detailSuggestedEventLeft,
              width: detailSuggestedEventWidth,
            }}
          >
            <strong>{meetingTitle || "아이데이션 회의"}</strong>
            <span>{formatCompactTime(timeInfo.start, timeInfo.end)}, 회의실 6</span>
          </span>
          {detailBusyEvents.map((event) => (
            <span
              className={`detail-busy-event ${event.className}`}
              style={{ ...detailTimelineEventStyle(event.startMinutes, event.endMinutes), left: event.left }}
              key={`${event.left}-${event.title}-${event.timeLabel}`}
            >
              <span className={`detail-busy-icon ${event.icon}`} aria-hidden="true">
                {event.icon === "burden" ? "!" : ""}
              </span>
              <strong>{event.title}</strong>
              <em>{event.timeLabel}</em>
            </span>
          ))}
        </div>
      </div>
      <header className="time-detail-header">
        <StatusBar />
        <div className="time-detail-controls">
          <PressableButton className="detail-round-back" type="button" aria-label="결과로 돌아가기" onClick={onBack}>
            <span aria-hidden="true" />
          </PressableButton>
          <div className="detail-chip-strip" ref={detailChipStripRef}>
            {chipCandidates.map((chipCandidate) => {
              const { burdenCount: chipBurdenCount, possibleCount: chipPossibleCount } = mapAttendeesToCandidatePeople(attendees, chipCandidate);
              const isActiveChip = chipCandidate.id === activeDetailCandidate.id;

              return (
                <PressableButton
                  className={`detail-rank-chip ${isActiveChip ? "selected" : ""}`}
                  type="button"
                  pressedScale={0.98}
                  onClick={() => setActiveDetailCandidateId(chipCandidate.id)}
                  key={chipCandidate.id}
                >
                  <b>{chipPossibleCount}명 가능</b>
                  <i aria-hidden="true" />
                  <span>부담 {chipBurdenCount}명</span>
                  {chipCandidate.label && <em>{chipCandidate.label}</em>}
                </PressableButton>
              );
            })}
          </div>
        </div>
        <div className="time-detail-day-strip">
          <span className="detail-day-date">{timeInfo.monthDay}</span>
          <div
            className="detail-day-groups"
            ref={detailDayGroupsRef}
            onScroll={(event) => syncDetailHorizontalScroll("groups", event.currentTarget.scrollLeft)}
          >
            <div className="detail-day-group">
              <DetailAvatarGroup people={availablePeople} />
              <span>참석 가능</span>
            </div>
            {focusPeople.map((person) => {
              const personIndex = attendees.findIndex((attendee) => attendee.id === person.id);
              const burdenIndex = personIndex >= 0 ? activeBurdenAttendeeIndexes.indexOf(personIndex) : -1;
              const reasonLabel =
                person.status === "burden"
                  ? formatDetailFocusReason(getBurdenReasonList(activeDetailCandidate, burdenCount)[Math.max(0, burdenIndex)] ?? "회의 많음")
                  : "참석 불가";

              return (
                <PressableButton
                  className={`detail-day-group detail-focus-group ${person.id === focusedDetailPerson?.id ? "selected" : ""}`}
                  type="button"
                  pressedScale={0.98}
                  onClick={() => setFocusedDetailPersonId(person.id)}
                  key={person.id}
                >
                  <DetailAvatarGroup people={[person]} />
                  <span>{reasonLabel}</span>
                </PressableButton>
              );
            })}
          </div>
        </div>
      </header>
      <motion.section
        className="time-detail-sheet"
        initial={{ y: "100%", top: detailSheetCollapsedTop }}
        animate={{ y: 0, top: isDetailSheetExpanded ? detailSheetExpandedTop : detailSheetCollapsedTop }}
        transition={timeResultsListTransition}
        drag="y"
        dragControls={detailSheetDragControls}
        dragListener
        dragConstraints={{ top: 0, bottom: 0 }}
        dragElastic={0.08}
        onDragStart={() => {
          detailSheetDidDragRef.current = true;
        }}
        onDragEnd={(_, info) => {
          if (info.offset.y < -36 || info.velocity.y < -360) {
            setIsDetailSheetExpanded(true);
            return;
          }

          if (info.offset.y > 36 || info.velocity.y > 360) {
            setIsDetailSheetExpanded(false);
          }
        }}
      >
        <button
          className="time-detail-handle-button"
          type="button"
          aria-label={isDetailSheetExpanded ? "상세 접기" : "상세 펼치기"}
          onClick={() => {
            if (detailSheetDidDragRef.current) {
              detailSheetDidDragRef.current = false;
              return;
            }

            setIsDetailSheetExpanded((current) => !current);
          }}
        >
          <span className="time-detail-handle" />
        </button>
        <div className="detail-sheet-scroll">
          <div className="detail-date-picker">
            <strong>{meetingTitle || "아이데이션 회의"}</strong>
            <div className="detail-date-row">
              <PressableButton className="detail-date-nav prev" type="button" aria-label="이전 시간" pressedScale={0.98}>
                <span aria-hidden="true" />
              </PressableButton>
              <div>
                <b>{timeInfo.monthDay} {timeInfo.weekday}</b>
                <span>{formatCompactTime(timeInfo.start, timeInfo.end)}</span>
              </div>
              <PressableButton className="detail-date-nav next" type="button" aria-label="다음 시간" pressedScale={0.98}>
                <span aria-hidden="true" />
              </PressableButton>
            </div>
          </div>
          <div className="detail-sheet-divider" />
          <div className="detail-summary-block">
            {activeDetailCandidate.label && <span>{activeDetailCandidate.label}</span>}
            <strong>{possibleCount}명 가능</strong>
            <p>
              <b className={burdenCount > 0 ? "has-burden" : undefined}>부담 {burdenCount}명</b>{burdenText}
            </p>
            <div className="detail-people-row">
              <DetailAvatarGroup people={required} />
              {optional.length > 0 && (
                <>
                  <span className="candidate-divider" aria-hidden="true" />
                  <DetailAvatarGroup people={optional} />
                </>
              )}
            </div>
          </div>
          <div className="detail-option-list">
            <PressableButton className="detail-option-row" type="button" pressedScale={0.98}>
              <span>
                <em>회의실</em>
                <b><span className="room-icon" aria-hidden="true" />7F 회의실 (6인)</b>
              </span>
              <i aria-hidden="true" />
            </PressableButton>
            <label className="detail-option-row muted input-row">
              <span>
                <em>설명</em>
                <input
                  type="text"
                  value={meetingDescription}
                  placeholder="추가하기"
                  aria-label="설명"
                  onPointerDown={(event) => event.stopPropagation()}
                  onChange={(event) => setMeetingDescription(event.target.value)}
                />
              </span>
            </label>
            <button className="detail-option-row muted" type="button">
              <span>
                <em>화상 회의 링크</em>
                <b>추가하기</b>
              </span>
            </button>
            <button className="detail-option-row muted" type="button">
              <span>
                <em>링크</em>
                <b>추가</b>
              </span>
            </button>
          </div>
        </div>
      </motion.section>
      <motion.div
        className="time-detail-confirm-wrap"
        initial={false}
        animate={{
          y: 0,
          opacity: isConfirmingToHome ? 0 : 1,
        }}
        transition={{
          opacity: { duration: 0.16 },
        }}
      >
        <motion.button
          className="time-detail-confirm-button"
          type="button"
          onClick={confirmSelectedTime}
          disabled={isConfirmingToHome}
          animate={{ scale: isConfirmButtonPressed ? 0.98 : 1 }}
          transition={{ scale: isConfirmButtonPressed ? touchDownTransition : touchUpTransition }}
          onPointerDown={() => setIsConfirmButtonPressed(true)}
          onPointerUp={() => setIsConfirmButtonPressed(false)}
          onPointerCancel={() => setIsConfirmButtonPressed(false)}
          onPointerLeave={() => setIsConfirmButtonPressed(false)}
        >
          이 시간으로 확정
        </motion.button>
      </motion.div>
    </div>
  );
}

function TimeSearchResultsScreen({
  attendees,
  durationLabel,
  meetingTitle,
  recommendationCount,
  onBack,
  onClose,
  onConfirmCandidate,
}: {
  attendees: Attendee[];
  durationLabel: string;
  meetingTitle: string;
  recommendationCount: number;
  onBack: () => void;
  onClose: () => void;
  onConfirmCandidate: (candidate: GroupedTimeCandidate) => void;
}) {
  const groupedTimeCandidates = React.useMemo(() => groupTimeCandidatesByAvailability(attendees), [attendees]);
  const [detailCandidate, setDetailCandidate] = React.useState<GroupedTimeCandidate | null>(null);

  return (
    <div className="time-results-screen">
      <AnimatePresence mode="wait">
        {detailCandidate ? (
          <TimeCandidateDetailScreen
            attendees={attendees}
            candidate={detailCandidate}
            candidates={groupedTimeCandidates}
            durationLabel={durationLabel}
            meetingTitle={meetingTitle}
            onBack={() => setDetailCandidate(null)}
            onConfirm={onConfirmCandidate}
            key="detail"
          />
        ) : (
          <motion.div className="time-results-list-view" key="list" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.14 }}>
            <header className="time-results-header">
              <div className="time-results-summary">
                <PressableButton className="results-back-button" type="button" aria-label="뒤로" onClick={onBack}>
                  <span aria-hidden="true" />
                </PressableButton>
                <div>
                  <strong>{meetingTitle || "아이데이션 회의"}</strong>
                  <p>{attendees.length}명의 참석자 · {durationLabel}</p>
                </div>
                <PressableButton className="results-close-button" type="button" aria-label="홈으로" onClick={onClose}>
                  <span aria-hidden="true" />
                </PressableButton>
              </div>
              <div className="time-results-filters">
                <PressableButton className="filter-chip" type="button" pressedScale={0.98}>
                  7일 이내 <span className="chip-chevron" aria-hidden="true" />
                </PressableButton>
                <PressableButton className="filter-chip" type="button" pressedScale={0.98}>
                  추천 제외 {recommendationCount}개 <span className="chip-chevron" aria-hidden="true" />
                </PressableButton>
              </div>
            </header>
            <motion.main
              className="time-results-list"
              variants={resultListVariants}
              initial="hidden"
              animate="show"
              exit={{ opacity: 0 }}
              transition={{ duration: 0.12 }}
            >
              {groupedTimeCandidates.map((candidate, index) => (
                <TimeCandidateCard
                  attendees={attendees}
                  candidate={candidate}
                  index={index}
                  onSelect={setDetailCandidate}
                  key={candidate.id}
                />
              ))}
            </motion.main>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function App() {
  const calendarRef = useRef<HTMLElement>(null);
  const dayRef = useRef<HTMLDivElement>(null);
  const allDayRef = useRef<HTMLDivElement>(null);
  const isSyncingRef = useRef(false);
  const searchLoadingTimerRef = useRef<number | null>(null);
  const homeEventFeedbackTimerRef = useRef<number | null>(null);
  const homeCalloutTimerRef = useRef<number | null>(null);
  const [isAddFlowOpen, setIsAddFlowOpen] = React.useState(false);
  const [addFlowView, setAddFlowView] = React.useState<AddFlowView>("form");
  const [isAddFlowDimVisible, setIsAddFlowDimVisible] = React.useState(true);
  const [isAttendeeSearchOpen, setIsAttendeeSearchOpen] = React.useState(false);
  const [isSearchLoading, setIsSearchLoading] = React.useState(false);
  const [isSearchDismissing, setIsSearchDismissing] = React.useState(false);
  const [isReturningToForm, setIsReturningToForm] = React.useState(false);
  const [isPrimaryButtonMotionDisabled, setIsPrimaryButtonMotionDisabled] = React.useState(false);
  const [meetingTitle, setMeetingTitle] = React.useState("");
  const [attendeeQuery, setAttendeeQuery] = React.useState("");
  const [recommendationValues, setRecommendationValues] = React.useState(createInitialRecommendationValues);
  const [attendees, setAttendees] = React.useState<Attendee[]>([
    { id: "kim-jungwook", name: "김정욱", badge: "필수", avatarColor: selfAvatarColor, isSelf: true },
  ]);
  const [homeDayHeaders, setHomeDayHeaders] = React.useState<DayHeader[]>(defaultDayHeaders);
  const [homeCalendarEvents, setHomeCalendarEvents] = React.useState<CalendarEvent[]>(events);
  const [newHomeEventId, setNewHomeEventId] = React.useState<string | null>(null);
  const [isHomeCompletionCalloutVisible, setIsHomeCompletionCalloutVisible] = React.useState(false);
  const [pendingAttendeeColor, setPendingAttendeeColor] = React.useState(() => pickUniqueAvatarColor([selfAvatarColor]));
  const recommendationSummary = React.useMemo(
    () => createRecommendationSummary(recommendationValues),
    [recommendationValues],
  );
  const selectedRecommendationCount = React.useMemo(
    () => Object.values(recommendationValues).filter(Boolean).length,
    [recommendationValues],
  );

  React.useEffect(() => {
    setAttendees((currentAttendees) => ensureUniqueAttendeeColors(currentAttendees));
  }, []);

  React.useEffect(() => {
    return () => {
      if (searchLoadingTimerRef.current !== null) {
        window.clearTimeout(searchLoadingTimerRef.current);
      }
      if (homeEventFeedbackTimerRef.current !== null) {
        window.clearTimeout(homeEventFeedbackTimerRef.current);
      }
      if (homeCalloutTimerRef.current !== null) {
        window.clearTimeout(homeCalloutTimerRef.current);
      }
    };
  }, []);

  const closeAddFlow = React.useCallback(() => {
    if (searchLoadingTimerRef.current !== null) {
      window.clearTimeout(searchLoadingTimerRef.current);
      searchLoadingTimerRef.current = null;
    }

    setIsAddFlowOpen(false);
    setAddFlowView("form");
    setIsAddFlowDimVisible(true);
    setIsAttendeeSearchOpen(false);
    setIsSearchLoading(false);
    setIsSearchDismissing(false);
    setIsReturningToForm(false);
    setAttendeeQuery("");
    setPendingAttendeeColor(pickUniqueAvatarColor(attendees.map((attendee) => attendee.avatarColor)));
  }, [attendees]);

  const confirmCandidateToHome = React.useCallback((candidate: GroupedTimeCandidate) => {
    const timeInfo = parseCandidateDateText(candidate.dateText);
    const eventId = `confirmed-${candidate.id}-${Date.now()}`;
    const homeTop = getHomeEventTop(timeInfo.startMinutes);
    const homeHeight = getHomeEventHeight(timeInfo.startMinutes, timeInfo.endMinutes);
    const homeEvent: CalendarEvent = {
      id: eventId,
      title: meetingTitle || "아이데이션 회의",
      meta: `${formatCompactTime(timeInfo.start, timeInfo.end)},`,
      detail: "회의실 6",
      day: 2,
      top: homeTop,
      height: homeHeight,
      kind: "tentative",
    };

    setHomeDayHeaders(createHomeDayHeadersFromCandidate(timeInfo));
    setHomeCalendarEvents([homeEvent]);
    setNewHomeEventId(null);
    setIsHomeCompletionCalloutVisible(false);
    setIsPrimaryButtonMotionDisabled(true);
    closeAddFlow();
    window.setTimeout(() => setIsPrimaryButtonMotionDisabled(false), 120);

    if (homeEventFeedbackTimerRef.current !== null) {
      window.clearTimeout(homeEventFeedbackTimerRef.current);
      homeEventFeedbackTimerRef.current = null;
    }
    if (homeCalloutTimerRef.current !== null) {
      window.clearTimeout(homeCalloutTimerRef.current);
      homeCalloutTimerRef.current = null;
    }

    window.setTimeout(() => {
      const targetScrollTop = Math.max(0, timelinePaddingY + (timeInfo.startMinutes / 60 - 1) * hourRowHeight - 170);
      calendarRef.current?.scrollTo({ top: targetScrollTop, behavior: "smooth" });
    }, 80);

    homeEventFeedbackTimerRef.current = window.setTimeout(() => {
      setNewHomeEventId(eventId);
      setIsHomeCompletionCalloutVisible(true);

      homeEventFeedbackTimerRef.current = window.setTimeout(() => {
        homeEventFeedbackTimerRef.current = null;
        setNewHomeEventId(null);
      }, 1400);

      homeCalloutTimerRef.current = window.setTimeout(() => {
        homeCalloutTimerRef.current = null;
        setIsHomeCompletionCalloutVisible(false);
      }, 2600);
    }, 1000);
  }, [closeAddFlow, meetingTitle]);

  const startTimeSearch = React.useCallback(() => {
    if (isSearchLoading || isSearchDismissing) return;

    setIsSearchLoading(true);
    searchLoadingTimerRef.current = window.setTimeout(() => {
      setIsSearchLoading(false);
      setIsSearchDismissing(true);
      setAddFlowView("results");
      searchLoadingTimerRef.current = window.setTimeout(() => {
        searchLoadingTimerRef.current = null;
        setIsSearchDismissing(false);
      }, 420);
    }, 2000);
  }, [isSearchDismissing, isSearchLoading]);

  const returnToAddFlowForm = React.useCallback(() => {
    setIsReturningToForm(true);
    setAddFlowView("form");
    window.setTimeout(() => setIsReturningToForm(false), 260);
  }, []);

  const addAttendee = React.useCallback((name: string) => {
    const trimmedName = name.trim();
    if (!trimmedName) return;

    const usedColors = attendees.map((attendee) => attendee.avatarColor);
    const avatarColor = usedColors.map(normalizeHexColor).includes(normalizeHexColor(pendingAttendeeColor))
      ? pickUniqueAvatarColor(usedColors)
      : pendingAttendeeColor;

    setAttendees((currentAttendees) => [
      {
        id: `${trimmedName}-${Date.now()}`,
        name: trimmedName,
        badge: "필수",
        avatarColor,
      },
      ...currentAttendees,
    ]);
    setAttendeeQuery("");
    setPendingAttendeeColor(pickUniqueAvatarColor([avatarColor, ...usedColors]));
  }, [attendees, pendingAttendeeColor]);

  const removeAttendee = React.useCallback((id: string) => {
    const nextAttendees = attendees.filter((attendee) => attendee.id !== id);

    setAttendees(nextAttendees);
    setPendingAttendeeColor((currentColor) => {
      const nextColors = nextAttendees.map((attendee) => attendee.avatarColor);

      return nextColors.map(normalizeHexColor).includes(normalizeHexColor(currentColor))
        ? pickUniqueAvatarColor(nextColors)
        : currentColor;
    });
  }, [attendees]);

  const toggleAttendeeBadge = React.useCallback((id: string) => {
    setAttendees((currentAttendees) =>
      currentAttendees.map((attendee) =>
        attendee.id === id
          ? { ...attendee, badge: attendee.badge === "필수" ? "선택" : "필수" }
          : attendee,
      ),
    );
  }, []);

  const toggleRecommendationSetting = React.useCallback((id: string) => {
    setRecommendationValues((currentValues) => ({ ...currentValues, [id]: !currentValues[id] }));
  }, []);

  const syncScroll = React.useCallback((source: React.RefObject<HTMLElement | HTMLDivElement | null>) => {
    if (isSyncingRef.current || !source.current) return;

    isSyncingRef.current = true;
    const left = source.current.scrollLeft;
    for (const ref of [calendarRef, dayRef, allDayRef]) {
      if (ref.current && ref !== source) {
        ref.current.scrollLeft = left;
      }
    }
    requestAnimationFrame(() => {
      isSyncingRef.current = false;
    });
  }, []);

  return (
    <div className="page-shell">
      <div className="phone-frame">
        <Header dayRef={dayRef} allDayRef={allDayRef} dayHeaders={homeDayHeaders} />
        <CalendarGrid
          calendarRef={calendarRef}
          calendarEvents={homeCalendarEvents}
          newEventId={newHomeEventId}
          dayHeaders={homeDayHeaders}
          showNowIndicator={homeCalendarEvents === events}
        />
        <AnimatePresence>
          {isAddFlowOpen && (addFlowView !== "results" || isSearchDismissing) && (
            <AddFlowOverlay
              view={addFlowView}
              isDimVisible={isAddFlowDimVisible}
              isSearchDismissing={isSearchDismissing}
              isReturningToForm={isReturningToForm}
              isAttendeeSearchOpen={isAttendeeSearchOpen}
              meetingTitle={meetingTitle}
              attendeeQuery={attendeeQuery}
              attendees={attendees}
              pendingAttendeeColor={pendingAttendeeColor}
              recommendationSummary={recommendationSummary}
              onBackdropClick={closeAddFlow}
              onAttendeeSearchClick={() => {
                if (!isAttendeeSearchOpen) {
                  setPendingAttendeeColor(pickUniqueAvatarColor(attendees.map((attendee) => attendee.avatarColor)));
                }
                setIsAttendeeSearchOpen(true);
              }}
              onMeetingTitleChange={setMeetingTitle}
              onAttendeeQueryChange={setAttendeeQuery}
              onAddAttendee={addAttendee}
              onRemoveAttendee={removeAttendee}
              onToggleAttendeeBadge={toggleAttendeeBadge}
              onOpenRecommendations={() => setAddFlowView("recommendations")}
            />
          )}
        </AnimatePresence>
        <AnimatePresence>
          {addFlowView === "recommendations" && (
            <motion.div
              className="recommendation-settings-screen"
              key="recommendations"
              initial={{ x: "100%" }}
              animate={{ x: 0 }}
              exit={{ x: "100%" }}
              transition={pushTransition}
            >
              <RecommendationSettingsScreen
                values={recommendationValues}
                onBack={() => setAddFlowView("form")}
                onToggle={toggleRecommendationSetting}
              />
            </motion.div>
          )}
        </AnimatePresence>
        <AnimatePresence>
          {addFlowView === "results" && (
            <motion.div
              className="time-results-shell"
              key="time-results"
              initial={false}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.12 }}
            >
              <TimeSearchResultsScreen
                attendees={attendees}
                durationLabel={meetingDurationLabel}
                meetingTitle={meetingTitle}
                recommendationCount={selectedRecommendationCount}
                onBack={returnToAddFlowForm}
                onClose={closeAddFlow}
                onConfirmCandidate={confirmCandidateToHome}
              />
            </motion.div>
          )}
        </AnimatePresence>
        <AnimatePresence>
          {isHomeCompletionCalloutVisible && (
            <motion.div
              className="home-completion-callout"
              role="status"
              initial={{ opacity: 0, y: 8, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -4, scale: 0.98 }}
              transition={{ type: "spring", stiffness: 480, damping: 38 }}
            >
              회의 일정을 추가했어요
            </motion.div>
          )}
        </AnimatePresence>
        <AddFlowPrimaryButton
          isOpen={isAddFlowOpen}
          isPushed={addFlowView === "recommendations"}
          isLoading={isSearchLoading}
          isDismissing={isSearchDismissing}
          isReturning={false}
          disableMotion={isPrimaryButtonMotionDisabled}
          onClick={() => {
            if (isAddFlowOpen) {
              startTimeSearch();
              return;
            }

            setIsPrimaryButtonMotionDisabled(false);
            setIsAddFlowOpen(true);
            setAddFlowView("form");
            setIsAddFlowDimVisible(true);
            setIsAttendeeSearchOpen(false);
            setIsSearchLoading(false);
            setIsSearchDismissing(false);
            setIsReturningToForm(false);
            setAttendeeQuery("");
            setPendingAttendeeColor(pickUniqueAvatarColor(attendees.map((attendee) => attendee.avatarColor)));
          }}
        />
      </div>
    </div>
  );
}

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
