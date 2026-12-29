export type StaffRole = 'admin' | 'counter' | 'kitchen' | 'waiter';

export type SessionStatus = 'open' | 'bill_requested' | 'paid' | 'closed';

export type OrderStatus =
  | 'new'
  | 'accepted'
  | 'preparing'
  | 'ready'
  | 'served'
  | 'cancelled';

export type ServiceRequestType =
  | 'call_waiter'
  | 'ask_bill'
  | 'water'
  | 'cutlery'
  | 'cash_payment';

export type ServiceRequestStatus = 'open' | 'acknowledged' | 'resolved';

export type PaymentProvider = 'razorpay' | 'cash' | 'card_pos' | 'upi_pos';
export type PaymentStatus = 'created' | 'pending' | 'verified' | 'failed' | 'refunded';

export type BookingStatus =
  | 'pending'
  | 'confirmed'
  | 'seated'
  | 'cancelled'
  | 'completed'
  | 'no_show';

export type GameMode = 'solo' | 'table' | 'venue';
export type GameRoomStatus = 'lobby' | 'active' | 'finished';

export interface RestaurantSettings {
  id: number;
  name: string;
  tagline: string;
  logo_url: string | null;
  address: string;
  phone: string;
  currency: 'INR';
  tax_rate_bps: number;
  google_review_url: string;
  wifi_ssid?: string;
  wifi_password?: string;
  wifi_security?: 'WPA' | 'WEP' | 'nopass';
  opening_hours_json: { open: string; close: string; note?: string };
  booking_slot_minutes: number;
  booking_open_time: string;
  booking_close_time: string;
  updated_at: string;
}

export interface StaffProfile {
  id: string;
  email: string;
  full_name: string;
  role: StaffRole;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface RestaurantTable {
  id: string;
  table_number: number;
  label: string;
  zone: string;
  capacity: number;
  qr_token: string;
  is_active: boolean;
  pos_x: number;
  pos_y: number;
  created_at: string;
  updated_at: string;
}

export interface TableSession {
  id: string;
  table_id: string;
  status: SessionStatus;
  subtotal_paise: number;
  tax_paise: number;
  total_paise: number;
  paid_paise: number;
  active_phone_count: number;
  opened_at: string;
  bill_requested_at: string | null;
  paid_at: string | null;
  closed_at: string | null;
  closed_by: string | null;
  updated_at: string;
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  description: string;
  image_url: string | null;
  sort_order: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface MenuItem {
  id: string;
  category_id: string;
  name: string;
  description: string;
  price_paise: number;
  image_url: string | null;
  is_veg: boolean;
  spice_level: 0 | 1 | 2 | 3;
  is_popular: boolean;
  is_available: boolean;
  prep_time_mins: number;
  tags: string[];
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface Order {
  id: string;
  session_id: string;
  table_id: string;
  round_number: number;
  client_device_id: string;
  client_request_id: string | null;
  status: OrderStatus;
  subtotal_paise: number;
  notes: string;
  accepted_by: string | null;
  accepted_at: string | null;
  preparing_at: string | null;
  ready_at: string | null;
  served_at: string | null;
  cancelled_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface OrderItem {
  id: string;
  order_id: string;
  session_id: string;
  menu_item_id: string;
  item_name: string;
  unit_price_paise: number;
  quantity: number;
  line_total_paise: number;
  notes: string;
  status: OrderStatus;
  created_at: string;
}

export interface ServiceRequest {
  id: string;
  session_id: string;
  table_id: string;
  type: ServiceRequestType;
  status: ServiceRequestStatus;
  message: string;
  resolved_by: string | null;
  resolved_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface Payment {
  id: string;
  session_id: string;
  table_id: string;
  provider: PaymentProvider;
  method: string | null;
  amount_paise: number;
  currency: 'INR';
  status: PaymentStatus;
  razorpay_order_id: string | null;
  razorpay_payment_id: string | null;
  recorded_by: string | null;
  verified_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface Review {
  id: string;
  session_id: string | null;
  table_id: string | null;
  rating: number;
  comment: string;
  guest_name: string;
  created_at: string;
}

export interface Quiz {
  id: string;
  title: string;
  description: string;
  question_count: number;
  seconds_per_question: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface QuizQuestionPublic {
  id: string;
  quiz_id: string;
  prompt: string;
  options: [string, string, string, string];
  sort_order: number;
}

export interface QuizQuestionAdmin extends QuizQuestionPublic {
  correct_index: 0 | 1 | 2 | 3;
  explanation: string;
  is_active: boolean;
  created_at: string;
}

export interface GameRoom {
  id: string;
  code: string;
  mode: GameMode;
  quiz_id: string;
  table_id: string | null;
  session_id: string | null;
  status: GameRoomStatus;
  current_question_index: number;
  question_started_at: string | null;
  started_at: string | null;
  finished_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface GamePlayer {
  id: string;
  room_id: string;
  table_id: string | null;
  client_device_id: string;
  display_name: string;
  score: number;
  correct_count: number;
  finished_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface Booking {
  id: string;
  table_id: string | null;
  booking_date: string;
  time_slot: string;
  guest_count: number;
  guest_name: string;
  guest_phone: string;
  special_request: string;
  status: BookingStatus;
  handled_by: string | null;
  confirmation_code: string;
  created_at: string;
  updated_at: string;
}
