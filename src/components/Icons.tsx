import {
  RiAlarmLine,
  RiApps2Line,
  RiArchiveLine,
  RiArrowGoBackLine,
  RiArrowGoForwardLine,
  RiArrowLeftSLine,
  RiArrowRightSLine,
  RiBarChartBoxLine,
  RiBatteryLowLine,
  RiBriefcase4Line,
  RiCalendar2Line,
  RiCalendarCheckLine,
  RiCheckboxCircleLine,
  RiCheckboxMultipleLine,
  RiCheckLine,
  RiCloseLine,
  RiDeleteBin6Line,
  RiFileCopyLine,
  RiFileTextLine,
  RiFilter3Line,
  RiFlashlightLine,
  RiFlightTakeoffLine,
  RiFolderLine,
  RiFolderLockLine,
  RiFoldersLine,
  RiFullscreenLine,
  RiHeart3Line,
  RiHome5Line,
  RiLineChartLine,
  RiLinksLine,
  RiListOrdered,
  RiListUnordered,
  RiMicLine,
  RiMoreFill,
  RiPauseFill,
  RiPlayFill,
  RiPushpinFill,
  RiPushpinLine,
  RiAddLine,
  RiRefreshLine,
  RiRocket2Line,
  RiSearchLine,
  RiSettings3Line,
  RiShieldCheckLine,
  RiSparkling2Line,
  RiStackLine,
  RiStarFill,
  RiStarLine,
  RiStopCircleLine,
  RiReceiptLine,
  RiUpload2Line,
  RiVolumeUpLine,
  RiWallet3Line,
} from 'react-icons/ri';
import type { ViewId } from '../types/cadence';

export function NavIcon({
  view,
  className = 'h-4 w-4',
}: {
  view: ViewId;
  className?: string;
}) {
  switch (view) {
    case 'dashboard':
      return <RiHome5Line className={className} />;
    case 'calendar':
      return <RiCalendar2Line className={className} />;
    case 'notes':
      return <RiFileTextLine className={className} />;
    case 'reports':
      return <RiBarChartBoxLine className={className} />;
    case 'startups':
      return <RiRocket2Line className={className} />;
    case 'career':
      return <RiBriefcase4Line className={className} />;
    case 'finance':
      return <RiLineChartLine className={className} />;
    case 'assets':
      return <RiStackLine className={className} />;
    case 'vault':
      return <RiFolderLockLine className={className} />;
    case 'life':
      return <RiHeart3Line className={className} />;
    case 'spaces':
      return <RiFoldersLine className={className} />;
    case 'wishlist':
      return <RiStarLine className={className} />;
    case 'blueprint':
      return <RiCalendarCheckLine className={className} />;
    case 'reset':
      return <RiRefreshLine className={className} />;
    case 'integrations':
      return <RiLinksLine className={className} />;
    case 'settings':
      return <RiSettings3Line className={className} />;
  }
}

export function SearchIcon({ className = 'h-4 w-4' }: { className?: string }) {
  return <RiSearchLine className={className} />;
}

export function PlusIcon({ className = 'h-4 w-4' }: { className?: string }) {
  return <RiAddLine className={className} />;
}

export function AiIcon({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <path
        d="M11.5 2.5L13.65 8.35L19.5 10.5L13.65 12.65L11.5 18.5L9.35 12.65L3.5 10.5L9.35 8.35L11.5 2.5Z"
        fill="currentColor"
      />
      <path
        d="M19 15.5L19.85 17.65L22 18.5L19.85 19.35L19 21.5L18.15 19.35L16 18.5L18.15 17.65L19 15.5Z"
        fill="currentColor"
        opacity="0.82"
      />
      <circle cx="5.5" cy="18.5" r="1.25" fill="currentColor" opacity="0.65" />
    </svg>
  );
}

export function WalletIcon({ className = 'h-4 w-4' }: { className?: string }) {
  return <RiWallet3Line className={className} />;
}

export function GrowthIcon({ className = 'h-4 w-4' }: { className?: string }) {
  return <RiLineChartLine className={className} />;
}

export function PlaneIcon({ className = 'h-4 w-4' }: { className?: string }) {
  return <RiFlightTakeoffLine className={className} />;
}

export function BoltIcon({ className = 'h-4 w-4' }: { className?: string }) {
  return <RiFlashlightLine className={className} />;
}

export function ReceiptIcon({ className = 'h-4 w-4' }: { className?: string }) {
  return <RiReceiptLine className={className} />;
}

export function ShieldIcon({ className = 'h-4 w-4' }: { className?: string }) {
  return <RiShieldCheckLine className={className} />;
}

export function CheckIcon({ className = 'h-3.5 w-3.5' }: { className?: string }) {
  return <RiCheckLine className={className} />;
}

export function AppsIcon({ className = 'h-4 w-4' }: { className?: string }) {
  return <RiApps2Line className={className} />;
}

export function CloseIcon({ className = 'h-4 w-4' }: { className?: string }) {
  return <RiCloseLine className={className} />;
}

export function TrashIcon({ className = 'h-3.5 w-3.5' }: { className?: string }) {
  return <RiDeleteBin6Line className={className} />;
}

export function ChevronLeftIcon({
  className = 'h-4 w-4',
}: {
  className?: string;
}) {
  return <RiArrowLeftSLine className={className} />;
}

export function ChevronRightIcon({
  className = 'h-4 w-4',
}: {
  className?: string;
}) {
  return <RiArrowRightSLine className={className} />;
}

export function MicIcon({ className = 'h-4 w-4' }: { className?: string }) {
  return <RiMicLine className={className} />;
}

export function StopIcon({ className = 'h-4 w-4' }: { className?: string }) {
  return <RiStopCircleLine className={className} />;
}

export function VolumeIcon({ className = 'h-4 w-4' }: { className?: string }) {
  return <RiVolumeUpLine className={className} />;
}

export function PinIcon({ className = 'h-4 w-4' }: { className?: string }) {
  return <RiPushpinLine className={className} />;
}

export function PinFilledIcon({ className = 'h-4 w-4' }: { className?: string }) {
  return <RiPushpinFill className={className} />;
}

export function StarIcon({ className = 'h-4 w-4' }: { className?: string }) {
  return <RiStarLine className={className} />;
}

export function StarFilledIcon({ className = 'h-4 w-4' }: { className?: string }) {
  return <RiStarFill className={className} />;
}

export function ArchiveIcon({ className = 'h-4 w-4' }: { className?: string }) {
  return <RiArchiveLine className={className} />;
}

export function ExpandIcon({ className = 'h-4 w-4' }: { className?: string }) {
  return <RiFullscreenLine className={className} />;
}

export function CopyIcon({ className = 'h-4 w-4' }: { className?: string }) {
  return <RiFileCopyLine className={className} />;
}

export function MoreIcon({ className = 'h-4 w-4' }: { className?: string }) {
  return <RiMoreFill className={className} />;
}

export function FilterIcon({ className = 'h-4 w-4' }: { className?: string }) {
  return <RiFilter3Line className={className} />;
}

export function FolderIcon({ className = 'h-4 w-4' }: { className?: string }) {
  return <RiFolderLine className={className} />;
}

export function NoteFileIcon({ className = 'h-4 w-4' }: { className?: string }) {
  return <RiFileTextLine className={className} />;
}

export function ListBulletIcon({ className = 'h-4 w-4' }: { className?: string }) {
  return <RiListUnordered className={className} />;
}

export function ListNumberIcon({ className = 'h-4 w-4' }: { className?: string }) {
  return <RiListOrdered className={className} />;
}

export function ChecklistIcon({ className = 'h-4 w-4' }: { className?: string }) {
  return <RiCheckboxMultipleLine className={className} />;
}

export function LinkIcon({ className = 'h-4 w-4' }: { className?: string }) {
  return <RiLinksLine className={className} />;
}

export function PlayIcon({ className = 'h-4 w-4' }: { className?: string }) {
  return <RiPlayFill className={className} />;
}

export function PauseIcon({ className = 'h-4 w-4' }: { className?: string }) {
  return <RiPauseFill className={className} />;
}

export function SparkleIcon({ className = 'h-4 w-4' }: { className?: string }) {
  return <RiSparkling2Line className={className} />;
}

export function UploadIcon({ className = 'h-4 w-4' }: { className?: string }) {
  return <RiUpload2Line className={className} />;
}

export function UndoIcon({ className = 'h-4 w-4' }: { className?: string }) {
  return <RiArrowGoBackLine className={className} />;
}

export function RedoIcon({ className = 'h-4 w-4' }: { className?: string }) {
  return <RiArrowGoForwardLine className={className} />;
}

export function LowEnergyIcon({
  className = 'h-3.5 w-3.5',
}: {
  className?: string;
}) {
  return <RiBatteryLowLine className={className} />;
}

export function AlarmClockIcon({
  className = 'h-3.5 w-3.5',
}: {
  className?: string;
}) {
  return <RiAlarmLine className={className} />;
}

export function CircleCheckIcon({
  className = 'h-3.5 w-3.5',
}: {
  className?: string;
}) {
  return <RiCheckboxCircleLine className={className} />;
}

export function VeeOsMark({
  className = 'h-8 w-8',
}: {
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 64 56"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <path
        d="M13 40C17 29 33 13 47 10"
        stroke="#059669"
        strokeWidth="5.4"
        strokeLinecap="round"
      />
      <path
        d="M11 29C14 14 19 10 23 19L36 42C39 47 45 45 49 32"
        stroke="#FFFFFF"
        strokeWidth="8.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M11 29C14 14 19 10 23 19L36 42C39 47 45 45 49 32"
        stroke="#4F46E5"
        strokeWidth="5.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M47 10C53 10 53 19 46 28C36 40 21 48 13 42C11 40 12 37 14 35"
        stroke="#FFFFFF"
        strokeWidth="8"
        strokeLinecap="round"
      />
      <path
        d="M47 10C53 10 53 19 46 28C36 40 21 48 13 42C11 40 12 37 14 35"
        stroke="#D97706"
        strokeWidth="5.4"
        strokeLinecap="round"
      />
    </svg>
  );
}
