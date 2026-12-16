/* eslint-disable */
/** 
 * This file contains language specific message functions for tree-shaking. 
 * 
 *! WARNING: Only import messages from this file if you want to manually
 *! optimize your bundle. Else, import from the `messages.js` file. 
 * 
 * Your bundler will (in the future) automatically replace the index function 
 * with a language specific message function in the build step. 
 */


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const auth_signin_title = () => `Sign In`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const auth_signin_button = () => `Sign In`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const auth_signup_title = () => `Create Account`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const auth_signup_button = () => `Create Account`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const auth_email_label = () => `Email`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const auth_password_label = () => `Password`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const auth_confirm_password_label = () => `Confirm Password`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const auth_name_label = () => `Name (optional)`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const auth_forgot_password = () => `Forgot your password?`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const auth_reset_password_title = () => `Reset Password`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const auth_reset_password_button = () => `Reset Password`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const auth_no_account = () => `Don't have an account?`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const auth_signup_link = () => `Sign up`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const auth_have_account = () => `Already have an account?`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const auth_signin_link = () => `Sign in`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const auth_check_email = () => `Check your email`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const auth_reset_email_sent = () => `If an account exists with that email, we've sent password reset instructions.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const auth_verify_email_success = () => `Email verified successfully!`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const auth_verify_email_error = () => `Invalid or expired verification link.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const common_loading = () => `Loading...`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const common_error = () => `Something went wrong`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const common_close = () => `Close`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const common_or = () => `or`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const common_pagination = () => `Pagination`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const common_previous = () => `Previous`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const common_next = () => `Next`


/**
 * @param {{ current: NonNullable<unknown>, total: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const common_page_x_of_y = (params) => `Page ${params.current} of ${params.total}`


/**
 * @param {{ page: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const common_page_number = (params) => `Page ${params.page}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const common_go_to_account = () => `Go to Account`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const common_go_back = () => `Go Back`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const common_sign_in = () => `Sign In`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const common_try_again = () => `Try Again`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const common_cancel = () => `Cancel`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const auth_validation_email_invalid = () => `Please enter a valid email address`


/**
 * @param {{ min: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const auth_validation_password_min = (params) => `Password must be at least ${params.min} characters`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const auth_validation_password_letter = () => `Password must contain at least one letter`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const auth_validation_password_number = () => `Password must contain at least one number`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const auth_validation_password_required = () => `Password is required`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const auth_validation_passwords_mismatch = () => `Passwords do not match`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const account_profile_title = () => `Profile`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const account_profile_description = () => `Manage your account profile and preferences.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const account_danger_zone_title = () => `Danger zone`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const account_delete_title = () => `Delete account`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const account_delete_description = () => `Permanently delete your account. This cannot be undone — your profile and personal information will be removed.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const account_delete_subscriptions_note = () => `Cancel any active subscriptions first — deleting your account does not stop future billing.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const account_delete_confirm_label = () => `Type DELETE to confirm`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const account_delete_button = () => `Delete my account`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const account_personal_information = () => `Personal Information`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const account_display_name = () => `Display Name`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const account_display_name_placeholder = () => `Your display name`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const account_email = () => `Email`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const account_email_placeholder = () => `your@email.com`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const account_email_change_disclaimer = () => `Email cannot be changed here. Contact support for assistance.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const account_username = () => `Username`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const account_username_placeholder = () => `username`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const account_bio = () => `Bio`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const account_bio_placeholder = () => `Tell us about yourself`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const account_social_links = () => `Social Links`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const account_social_website = () => `Website`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const account_social_twitter = () => `Twitter`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const account_social_youtube = () => `YouTube`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const account_social_instagram = () => `Instagram`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const account_save_button = () => `Save Changes`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const account_save_success = () => `Profile updated successfully`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const account_save_error = () => `Failed to update profile`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const account_saving = () => `Saving...`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const account_avatar_heading = () => `Avatar`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const account_avatar_upload = () => `Upload New`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const account_avatar_save = () => `Save Avatar`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const account_avatar_uploading = () => `Uploading...`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const account_avatar_remove = () => `Remove`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const account_avatar_help = () => `JPG, GIF or PNG. Max size 5MB.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const account_notifications_save_button = () => `Save Preferences`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const account_notifications_title = () => `Notifications`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const account_notifications_description = () => `Manage how and when you receive notifications.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const account_notifications_email_section = () => `Email Notifications`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const account_notifications_follow_creators = () => `New content from followed creators`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const account_notifications_follow_creators_desc = () => `Get notified when creators you follow publish new content.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const account_notifications_receipts = () => `Purchase receipts`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const account_notifications_receipts_desc = () => `Receive email receipts for purchases.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const account_notifications_updates = () => `Product updates`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const account_notifications_updates_desc = () => `Learn about new features and improvements.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const account_notifications_marketing = () => `Marketing emails`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const account_notifications_marketing_desc = () => `Receive news and special offers.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const account_notifications_transactional = () => `Transactional emails`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const account_notifications_transactional_desc = () => `Essential emails about your account.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const account_notifications_digest = () => `Weekly digest`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const account_notifications_digest_desc = () => `Get a weekly summary of activity.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const account_notifications_save_success = () => `Preferences updated successfully`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const account_notifications_save_error = () => `Failed to update preferences`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const account_payments_title = () => `Payments`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const account_payments_description = () => `Manage your billing information and purchase history.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const account_payments_billing = () => `Billing Information`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const account_payments_billing_description = () => `Manage all your Codex subscriptions, payment methods and invoices in one place via the Stripe Customer Portal.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const account_payments_manage_billing = () => `Manage Billing`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const account_payments_none_placeholder = () => `No payment methods on file. Payment methods will be added when you make your first purchase.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const account_payments_history = () => `Purchase History`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const account_payments_none_history = () => `No purchases yet. Browse the Discover page to find content.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const account_payments_empty_description = () => `Your purchase history will appear here.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const account_payments_discover_link = () => `Browse Discover`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const account_payments_column_date = () => `Date`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const account_payments_column_content = () => `Content`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const account_payments_column_amount = () => `Amount`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const account_payments_column_status = () => `Status`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const account_payments_status_complete = () => `Complete`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const account_payments_status_pending = () => `Pending`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const account_payments_status_failed = () => `Failed`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const account_payments_status_refunded = () => `Refunded`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const account_payments_status_disputed = () => `Payment dispute`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const account_payments_status_unknown = () => `Unknown`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const account_payments_filter_all = () => `All`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const account_payments_filter_complete = () => `Complete`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const account_payments_filter_pending = () => `Pending`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const account_payments_filter_failed = () => `Failed`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const account_payments_filter_refunded = () => `Refunded`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const account_payments_kind_course = () => `Course`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const account_payments_load_failed = () => `We couldn't load your purchases.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const account_payments_load_failed_again = () => `We still couldn't load your purchases.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const account_payments_load_retry_ok = () => `Purchases loaded.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const account_settings_title = () => `Account Settings`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const account_error_not_found = () => `Account not found`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const account_error_not_found_description = () => `The account page you're looking for doesn't exist or has been moved.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const account_error_unauthorized = () => `You must be signed in to access this page`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const account_error_unauthorized_description = () => `Please sign in to access your account settings.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const account_error_forbidden = () => `You don't have permission to access this page`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const account_error_forbidden_description = () => `You don't have permission to view this account page.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const account_error_server_error = () => `Something went wrong. Please try again later.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const account_error_server_error_description = () => `An unexpected error occurred. Please try again later.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_toggle_menu = () => `Toggle menu`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_close_menu = () => `Close menu`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_view_public_site = () => `View Public Site`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_sidebar_collapse = () => `Collapse`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_sidebar_expand = () => `Expand sidebar`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_search_clear = () => `Clear search`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_search_empty = () => `No matching content`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_error_title = () => `Studio Error`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_error_description = () => `Something went wrong in the Studio. Please try again.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_error_back_to_org = () => `Back to Organization`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_switcher_personal = () => `Personal`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_switcher_organization = () => `Organization`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_switcher_personal_studio = () => `Personal Studio`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_switcher_add_organisation = () => `Add Organisation`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_switcher_switch_studio = () => `Studio`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_open_menu = () => `Open studio menu`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_create_title = () => `Create Organisation`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_create_description = () => `Set up a new organisation to collaborate with your team and publish content together.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_create_name_label = () => `Organisation name`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_create_name_placeholder = () => `e.g. Acme Studios`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_create_slug_label = () => `URL handle`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_create_slug_checking = () => `Checking availability…`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_create_slug_available = () => `This handle is available`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_create_slug_taken = () => `This handle is already taken`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_create_submit = () => `Create Organisation`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_create_success = () => `Organisation created successfully`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_create_error = () => `Failed to create organisation`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_access_denied = () => `Insufficient permissions`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_access_denied_description = () => `You don't have permission to access the Studio.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_navigation_home = () => `Home`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_navigation_explore = () => `Explore`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_navigation_creators = () => `Creators`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_navigation_library = () => `Library`


/**
 * @param {{ orgName: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_landing_title = (params) => `Welcome to ${params.orgName}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_landing_subtitle = () => `Discover amazing content from our creators`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_landing_explore_cta = () => `Explore Content`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_landing_featured_title = () => `Featured Content`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_landing_featured_empty = () => `No featured content available yet`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_hero_explore = () => `Start Exploring`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_hero_browse = () => `Browse Content`


/**
 * @param {{ title: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_hero_continue = (params) => `Continue: ${params.title}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_hero_go_to_studio = () => `Go to Studio`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_hero_my_library = () => `My Library`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_hero_meet_creators = () => `Meet Creators`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_hero_watch_film = () => `Watch our film`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_hero_watch_now = () => `Watch Now`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_hero_latest_release = () => `Latest Release`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_hero_free = () => `Free`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_hero_video_count = (params) => `${params.count} Videos`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_hero_audio_count = (params) => `${params.count} Audio`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_hero_written_count = (params) => `${params.count} Written`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_hero_items_count = (params) => `${params.count} items`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_hero_creators_count = (params) => `${params.count} creators`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_hero_creators_count_one = () => `1 creator`


/**
 * @param {{ hours: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_hero_hours = (params) => `${params.hours} hrs of content`


/**
 * @param {{ duration: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_hero_watch_film_duration = (params) => `Watch our film, ${params.duration}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_hero_explore_everything = () => `Explore everything`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_hero_play_preview = () => `Play the preview`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_hero_reel_label = () => `Showreel`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_hero_reel_preview_sound = () => `Preview with sound`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_hero_reel_theatre_close = () => `Close the preview`


/**
 * @param {{ length: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_hero_reel_theatre_caption = (params) => `Preview, ${params.length}`


/**
 * @param {{ number: NonNullable<unknown>, total: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_hero_reel_slide = (params) => `${params.number} of ${params.total}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_hero_reel_pause = () => `Pause the reel`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_hero_reel_play = () => `Play the reel`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_hero_reel_film_kicker = () => `Our film`


/**
 * @param {{ duration: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_hero_reel_film_kicker_duration = (params) => `Our film, ${params.duration}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_hero_reel_kind_film = () => `Film`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_hero_reel_kind_recording = () => `Recording`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_hero_reel_kind_essay = () => `Essay`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_hero_reel_kind_portal = () => `Portal`


/**
 * @param {{ name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_hero_join_name = (params) => `Join ${params.name}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_hero_follow_releases = () => `Follow for new releases`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_hero_follow_short = () => `+ Follow`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_hero_follow_note = () => `Free. We’ll tell you when something new lands.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_hero_join_note = () => `Everything here in one membership · cancel anytime`


/**
 * @param {{ name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_hero_search_placeholder = (params) => `Search ${params.name}`


/**
 * @param {{ kicker: NonNullable<unknown>, title: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_hero_piece_label = (params) => `${params.kicker}: ${params.title}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_hero_start_watching = () => `Start watching`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_hero_start_listening = () => `Start listening`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_hero_start_reading = () => `Start reading`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_hero_free_note_watch = () => `Some pieces are free to watch`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_hero_free_note_listen = () => `Some pieces are free to listen to`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_hero_free_note_read = () => `Some pieces are free to read`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_hero_kicker_featured_portal = () => `Featured portal`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_hero_kicker_featured_film = () => `Featured film`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_hero_kicker_featured_recording = () => `Featured recording`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_hero_kicker_featured_essay = () => `Featured essay`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_hero_kicker_new_film = () => `New film`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_hero_kicker_new_recording = () => `New recording`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_hero_kicker_new_essay = () => `New essay`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_hero_cta_portal = () => `Enter the portal`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_hero_cta_watch = () => `Watch the film`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_hero_cta_listen = () => `Listen`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_hero_cta_read = () => `Read the essay`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_hero_meta_portal = () => `A portal`


/**
 * @param {{ stages: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_hero_meta_portal_stages = (params) => `A portal in ${params.stages}`


/**
 * @param {{ practices: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_hero_meta_portal_practices = (params) => `A portal, with ${params.practices}`


/**
 * @param {{ stages: NonNullable<unknown>, practices: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_hero_meta_portal_both = (params) => `A portal in ${params.stages}, with ${params.practices}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_hero_stages_one = () => `1 stage`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_hero_stages_other = (params) => `${params.count} stages`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_hero_practices_one = () => `1 practice`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_hero_practices_other = (params) => `${params.count} practices`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_hero_meta_film = () => `A film`


/**
 * @param {{ minutes: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_hero_meta_film_minutes = (params) => `A ${params.minutes}-minute film`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_hero_meta_recording = () => `A recording`


/**
 * @param {{ minutes: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_hero_meta_recording_minutes = (params) => `A ${params.minutes}-minute recording`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_hero_meta_essay = () => `An essay`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_hero_facts_portals = (params) => `${params.count} portals`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_hero_facts_films_recordings = (params) => `${params.count} films & recordings`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_hero_facts_films = (params) => `${params.count} films`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_hero_facts_recordings = (params) => `${params.count} recordings`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_hero_facts_essays = (params) => `${params.count} essays`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_hero_facts_minutes = (params) => `${params.count} minutes to watch`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_hero_facts_hours = (params) => `${params.count} hours to watch`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_featured_content = () => `Featured Content`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_no_content_yet = () => `No content available yet`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const browse_topic_count_one = () => `1 piece`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const browse_topic_count_other = (params) => `${params.count} pieces`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const browse_topic_clear = () => `Clear`


/**
 * @param {{ name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const browse_topic_clear_label = (params) => `Clear topic filter: ${params.name}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const browse_topic_open_explore = () => `Open in Explore`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const browse_topic_see_all = (params) => `See all ${params.count} in Explore`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const browse_topic_loading = () => `Loading everything in this topic…`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const browse_topic_load_failed = () => `Couldn’t load every piece in this topic.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const browse_topic_retry = () => `Retry`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const topic_bar_label = () => `Filter by topic`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const topic_bar_all = () => `All topics`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const topic_bar_title = () => `Topics`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const topic_bar_see_all = (params) => `See all ${params.count}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const topic_bar_apply = () => `Apply`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const topic_bar_done = () => `Done`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_view_all_content = () => `View all content`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_follow = () => `Follow`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_following = () => `Following`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_follow_failed = () => `Couldn’t update your follow. Try again.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_unfollow = () => `Unfollow`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_followers_count = (params) => `${params.count} followers`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const followers_only_cta_title = () => `Follow to unlock`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const followers_only_cta_description = () => `This piece is free for followers. Follow to read the full article and get more like it in your feed.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const team_only_cta_title = () => `Team Only`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const team_only_cta_description = () => `This content is only available to team members`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const course_only_cta_title = () => `Part of a course`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const course_only_cta_description = () => `This lesson is available to people enrolled in its course.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_continue_watching_title = () => `Continue Watching`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_continue_watching_view_library = () => `View Library`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_new_releases_title = () => `New Releases`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_creators_preview_title = () => `Our Creators`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_creators_preview_view_all = () => `Meet All Creators`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_explore_title = () => `Explore`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_explore_subtitle = () => `Browse all content from our creators`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_explore_search_placeholder = () => `Search content...`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_explore_filter_all = () => `All`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_explore_filter_video = () => `Video`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_explore_filter_audio = () => `Recording`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_explore_filter_written = () => `Article`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_explore_sort_newest = () => `Newest`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_explore_sort_popular = () => `Popular`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_explore_sort_az = () => `A-Z`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_explore_empty = () => `No content found`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_explore_no_results = () => `No results match your search`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const explore_title = () => `Explore Content`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const explore_search_placeholder = () => `Search content...`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const explore_filter_all = () => `All Types`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const explore_filter_video = () => `Video`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const explore_filter_audio = () => `Recording`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const explore_filter_article = () => `Article`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const explore_sort_newest = () => `Newest`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const explore_sort_oldest = () => `Oldest`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const explore_sort_title = () => `A-Z`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const explore_sort_popular = () => `Most Popular`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const explore_sort_top_selling = () => `Top Selling`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const explore_no_content = () => `No content available yet`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const explore_no_content_description = () => `This organization hasn't published any content yet. Check back soon.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const explore_no_results = () => `No content matches your search`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const explore_clear_filters = () => `Clear filters`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const explore_filters_and_sort = () => `Filters & sort`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const explore_apply = () => `Apply`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const explore_done = () => `Done`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const explore_results_count_one = () => `1 result`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const explore_results_count_other = (params) => `${params.count} results`


/**
 * @param {{ query: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const explore_chip_search = (params) => `Search: “${params.query}”`


/**
 * @param {{ value: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const explore_chip_type = (params) => `Type: ${params.value}`


/**
 * @param {{ value: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const explore_chip_category = (params) => `Category: ${params.value}`


/**
 * @param {{ value: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const explore_chip_sort = (params) => `Sort: ${params.value}`


/**
 * @param {{ value: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const explore_chip_creator = (params) => `Creator: ${params.value}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const explore_chip_featured = () => `Featured`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const explore_portals_title = () => `Portals`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const explore_portals_rail_label = () => `Guided portals`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const explore_portals_count_one = () => `1 guided portal`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const explore_portals_count_other = (params) => `${params.count} guided portals`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const explore_portals_pathline = () => `Each portal stands on its own — begin wherever you feel the pull.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const explore_browse_everything = () => `Browse everything`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const explore_category_filter_label = () => `Filter by category`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const filters_active_count = (params) => `${params.count} active`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const topic_windows_label = () => `Topics`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const topic_windows_count_one = () => `1 piece`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const topic_windows_count_other = (params) => `${params.count} pieces`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const topic_windows_show_all = (params) => `Show all ${params.count}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const topic_windows_show_fewer = () => `Show fewer`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_creators_title = () => `Our Creators`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_creators_subtitle = () => `Meet the talented people behind the content`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_creators_empty = () => `No creators yet`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_creators_empty_description = () => `No creators have joined this organization yet. Check back soon.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_creators_latest_release = () => `Latest release`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_library_empty = () => `No purchases yet`


/**
 * @param {{ orgName: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_library_empty_description = (params) => `Content you purchase from ${params.orgName} will appear here.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_library_browse = () => `Browse Content`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_creators_content_count = (params) => `${params.count} content items`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_error_not_found = () => `Page not found`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_error_not_found_description = () => `The page you're looking for doesn't exist.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_error_unauthorized = () => `You must be signed in to access this page`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_error_unauthorized_description = () => `Please sign in to access this page.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_error_forbidden = () => `You don't have permission to access this page`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_error_forbidden_description = () => `You don't have permission to view this page.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_error_server_error = () => `Something went wrong. Please try again later.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_error_server_error_description = () => `An unexpected error occurred. Please try again later.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_error_unknown = () => `An unknown error occurred`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_error_unknown_description = () => `Something went wrong. Please try again.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_error_go_home = () => `Go Home`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_error_go_back = () => `Go Back`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const org_error_sign_in = () => `Sign In`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const footer_about = () => `About`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const footer_terms = () => `Terms`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const footer_privacy = () => `Privacy`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const footer_copyright = () => `© 2026 Codex. All rights reserved.`


/**
 * @param {{ platform: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const footer_powered_by = (params) => `Powered by ${params.platform}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const footer_powered_by_platform = () => `Revelations`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const errors_not_found = () => `Page not found`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const errors_not_found_description = () => `The page you're looking for doesn't exist or has been moved.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const errors_forbidden = () => `Access denied`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const errors_forbidden_description = () => `You don't have permission to view this page.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const errors_server_error = () => `Something went wrong`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const errors_server_error_description = () => `We're working on fixing this. Please try again.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const errors_generic = () => `Error`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const errors_generic_description = () => `An unexpected error occurred.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const errors_go_home = () => `Go Home`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const errors_go_back = () => `Go Back`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const errors_sign_in = () => `Sign In`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const errors_try_again = () => `Try Again`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const content_type_video = () => `Video`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const content_type_audio = () => `Recording`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const content_type_article = () => `Article`


/**
 * @param {{ title: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const content_view = (params) => `View ${params.title}`


/**
 * @param {{ title: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const content_thumbnail_alt = (params) => `Thumbnail for ${params.title}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const content_duration = () => `Duration`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const content_progress_completed = () => `Completed`


/**
 * @param {{ percent: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const content_progress_percent = (params) => `${params.percent}% watched`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const content_price_free = () => `Free`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const content_price_purchased = () => `Bought`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const content_price_included = () => `Included`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const content_detail_withdrawn_lead = () => `This is no longer on sale.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const content_detail_body_unavailable = () => `This text didn't load. Refresh the page to try again.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const content_detail_withdrawn_purchase = () => `It stays in your library because you bought it.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const content_detail_withdrawn_entitlement = () => `It stays in your library.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const content_detail_withdrawn_course = () => `It stays available as part of your course.`


/**
 * @param {{ date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const content_detail_withdrawn_subscription = (params) => `It's included in your subscription until ${params.date}.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const content_detail_purchase_cta = () => `Purchase to watch`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const content_detail_purchase_cta_description = () => `Get access to this content to start watching`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const content_detail_signin_watch_cta = () => `Sign in to watch`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const content_detail_signin_watch_description = () => `It's free — sign in to start watching`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const content_detail_signin_listen_cta = () => `Sign in to listen`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const content_detail_signin_listen_description = () => `It's free — sign in to start listening`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const content_detail_signin_free_cta = () => `Sign in to watch`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const content_detail_unplayable_watch = () => `This video isn't ready to play yet`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const content_detail_unplayable_listen = () => `This audio isn't ready to play yet`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const content_detail_unplayable_description = () => `You have access. Check back soon.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const content_detail_load_failed_watch = () => `We couldn't load this video`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const content_detail_load_failed_listen = () => `We couldn't load this audio`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const content_detail_access_check_failed_cta = () => `We couldn't check your access`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const content_detail_refresh_description = () => `Refresh the page to try again.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const content_detail_followers_watch_description = () => `It's free for followers. Follow to start watching.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const content_detail_followers_listen_description = () => `It's free for followers. Follow to start listening.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const content_detail_locked_cta = () => `Access required`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const content_detail_locked_cta_description = () => `You don't have access to this yet.`


/**
 * @param {{ creator: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const content_detail_by_creator = (params) => `By ${params.creator}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const content_detail_about = () => `About this content`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const piece_kind_video = () => `Video`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const piece_kind_audio = () => `Recording`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const piece_kind_written = () => `Article`


/**
 * @param {{ kind: NonNullable<unknown>, length: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const piece_meta = (params) => `${params.kind}, ${params.length}`


/**
 * @param {{ kind: NonNullable<unknown>, length: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const piece_meta_read = (params) => `${params.kind}, ${params.length} read`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const piece_meta_in = () => `in`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const piece_play = () => `Play`


/**
 * @param {{ length: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const piece_play_line = (params) => `Play, ${params.length}`


/**
 * @param {{ time: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const piece_resume_from = (params) => `Resume from ${params.time}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const piece_start_again = () => `Start again`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const piece_preview_line = () => `Play a 30-second preview`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const piece_actions = () => `Actions`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const piece_save = () => `Save`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const piece_saved = () => `Saved`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const piece_play_next = () => `Play next`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const piece_plays_next = () => `It plays next.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const piece_preview = () => `Preview`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const piece_share = () => `Share`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const piece_link_copied = () => `Link copied.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const piece_link_not_copied = () => `The link could not be copied.`


/**
 * @param {{ kind: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const piece_about_label = (params) => `About this ${params.kind}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const piece_about_more = () => `more`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const piece_about_less = () => `Show less`


/**
 * @param {{ name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const piece_maker_see = (params) => `${params.name}. See their page`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const piece_maker_pieces = (params) => `${params.count} pieces here`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const piece_maker_piece_one = () => `1 piece here`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const piece_portals_free_kicker = () => `If that lands`


/**
 * @param {{ title: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const piece_portals_free_title = (params) => `Keep going with ${params.title}`


/**
 * @param {{ title: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const piece_portals_free_line = (params) => `This is part of ${params.title}. Carry on along the whole path whenever you feel ready.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const piece_portals_one_kicker = () => `Part of a portal`


/**
 * @param {{ title: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const piece_portals_one_line = (params) => `This stands on its own, or arrives inside ${params.title}.`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const piece_portals_many_kicker = (params) => `Part of ${params.count} portals`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const piece_portals_many_title = () => `Where this sits`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const piece_portals_line_either = () => `This stands on its own, or arrives inside either of these.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const piece_portals_line_any = () => `This stands on its own, or arrives inside any of these.`


/**
 * @param {{ position: NonNullable<unknown>, total: NonNullable<unknown>, stage: NonNullable<unknown>, name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const piece_portal_place = (params) => `Practice ${params.position} of ${params.total}, in stage ${params.stage}, ${params.name}`


/**
 * @param {{ position: NonNullable<unknown>, total: NonNullable<unknown>, stage: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const piece_portal_place_unnamed = (params) => `Practice ${params.position} of ${params.total}, in stage ${params.stage}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const piece_portal_open = () => `Open to you`


/**
 * @param {{ done: NonNullable<unknown>, total: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const piece_portal_you_are = (params) => `You are ${params.done} of ${params.total} in.`


/**
 * @param {{ title: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const piece_portal_progress_label = (params) => `How far you are in ${params.title}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const piece_portals_failed = () => `The portals this is part of could not be loaded. Refresh to try again.`


/**
 * @param {{ name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const piece_more_from = (params) => `More from ${params.name}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const piece_aside_label = () => `Up next and more`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const piece_peek_open = () => `Open the whole page`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const piece_peek_close = () => `Close`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const piece_peek_down = () => `Back to the preview`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const piece_back = () => `Back`


/**
 * @param {{ place: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const piece_back_to = (params) => `Back to ${params.place}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const content_detail_benefits_heading = () => `What you'll get`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const content_detail_benefit_hd_video = () => `HD video`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const content_detail_benefit_hq_audio = () => `High-quality audio`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const content_detail_benefit_full_article = () => `Full article`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const content_detail_benefit_lifetime_access = () => `Lifetime access`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const content_detail_benefit_progress_tracking = () => `Progress tracking`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const content_detail_benefit_any_device = () => `Watch on any device`


/**
 * @param {{ creator: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const content_detail_more_from_creator = (params) => `More from ${params.creator}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const content_detail_journey_part_of_kicker = () => `Part of a journey`


/**
 * @param {{ course: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const content_detail_journey_part_of_body = (params) => `This practice stands on its own — or arrives inside ${params.course}.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const content_detail_journey_free_kicker = () => `If that lands`


/**
 * @param {{ course: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const content_detail_journey_free_title = (params) => `Keep going with ${params.course}`


/**
 * @param {{ course: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const content_detail_journey_free_body = (params) => `This practice is part of ${params.course}. Continue the whole path whenever you feel ready.`


/**
 * @param {{ course: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const content_detail_journey_see_journey = (params) => `See the ${params.course} journey`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_dashboard_title = () => `Dashboard`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_dashboard_subtitle = () => `Overview of your organization's performance`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_creator_dashboard_subtitle = () => `Overview of your personal content`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_stat_revenue = () => `Revenue`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_stat_customers = () => `Customers`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_stat_content = () => `Content`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_stat_media = () => `Media`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_stat_views = () => `Views`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_activity_title = () => `Recent Activity`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_activity_empty = () => `No recent activity`


/**
 * @param {{ title: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_activity_purchase = (params) => `${params.title} was purchased`


/**
 * @param {{ title: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_activity_publish = (params) => `${params.title} was published`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_activity_signup = () => `New member joined`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_quick_actions = () => `Quick Actions`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_action_create_content = () => `Create Content`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_action_upload_media = () => `Upload Media`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_action_analytics = () => `View Analytics`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_action_manage_team = () => `Manage Team`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_action_edit_branding = () => `Edit Branding`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_action_view_site = () => `View Public Site`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_onboarding_title = () => `Get set up`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_onboarding_subtitle = () => `A few steps to your first sale.`


/**
 * @param {{ completed: NonNullable<unknown>, total: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_onboarding_progress = (params) => `${params.completed} of ${params.total}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_onboarding_dismiss = () => `Dismiss checklist`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_onboarding_step_done = () => `Done`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_onboarding_profile_title = () => `Creator profile complete`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_onboarding_profile_description = () => `Your public creator profile is live.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_onboarding_payouts_title = () => `Connect payouts`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_onboarding_payouts_description = () => `Add a Stripe account so you can get paid.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_onboarding_payouts_cta = () => `Set up`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_onboarding_media_title = () => `Upload your first media`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_onboarding_media_description = () => `Add a video or audio file — we transcode it for streaming.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_onboarding_media_cta = () => `Upload`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_onboarding_publish_title = () => `Publish your first content`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_onboarding_publish_description = () => `Wrap your media in a page and share it with your audience.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_onboarding_publish_cta = () => `Create`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_onboarding_optional_label = () => `Optional`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_onboarding_studio_title = () => `Open a studio`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_onboarding_studio_description = () => `Add branding, a team, and subscription tiers with your own studio.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_onboarding_studio_cta = () => `Create studio`


/**
 * @param {{ position: NonNullable<unknown>, total: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const onboarding_step_of = (params) => `Step ${params.position} of ${params.total}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const onboarding_skip_all = () => `Skip setup`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const onboarding_back = () => `Back`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const onboarding_step_essentials_label = () => `Basics`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const onboarding_step_profile_label = () => `Profile`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const onboarding_step_payouts_label = () => `Payouts`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const onboarding_step_finish_label = () => `Done`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const onboarding_connect_success = () => `Payouts connected — you're ready to get paid.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const onboarding_connect_sync_failed = () => `We couldn't confirm your payout status yet — it can take a moment to update.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const onboarding_connect_refresh = () => `Payout setup wasn't finished. You can pick up where you left off below.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const onboarding_essentials_title = () => `Claim your creator name`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const onboarding_essentials_subtitle = () => `This becomes your public profile address. You can change everything else later.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const onboarding_essentials_username_label = () => `Username`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const onboarding_essentials_username_help = () => `Lowercase letters, numbers and hyphens — this becomes your public profile URL.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const onboarding_essentials_submit = () => `Continue`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const onboarding_essentials_submitting = () => `Setting up…`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const onboarding_profile_title = () => `Add a face and a bio`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const onboarding_profile_subtitle = () => `Help people recognise you. All optional — you can add these anytime.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const onboarding_profile_avatar_label = () => `Profile photo`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const onboarding_profile_avatar_cta = () => `Upload photo`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const onboarding_profile_avatar_uploading = () => `Uploading…`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const onboarding_profile_bio_label = () => `Bio`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const onboarding_profile_bio_placeholder = () => `Tell your audience what you make…`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const onboarding_profile_links_label = () => `Links`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const onboarding_profile_website = () => `Website`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const onboarding_profile_twitter = () => `Twitter / X`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const onboarding_profile_youtube = () => `YouTube`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const onboarding_profile_instagram = () => `Instagram`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const onboarding_profile_continue = () => `Save and continue`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const onboarding_profile_skip = () => `Skip for now`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const onboarding_profile_saving = () => `Saving…`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const onboarding_payouts_title = () => `Set up payouts`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const onboarding_payouts_subtitle = () => `Connect a Stripe account so you can get paid when people buy or subscribe.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const onboarding_payouts_connect_cta = () => `Connect payouts`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const onboarding_payouts_connecting = () => `Opening Stripe…`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const onboarding_payouts_connected_title = () => `Payouts connected`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const onboarding_payouts_connected_body = () => `You're all set to get paid.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const onboarding_payouts_continue = () => `Continue`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const onboarding_payouts_skip = () => `I'll do this later`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const onboarding_payouts_error = () => `We couldn't start payout setup. Please try again.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const onboarding_finish_title = () => `You're all set up`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const onboarding_finish_subtitle = () => `Your creator profile is ready. Time to make something.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const onboarding_finish_primary_cta = () => `Create your first content`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const onboarding_finish_secondary_cta = () => `Go to my dashboard`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const onboarding_finish_payouts_reminder = () => `You can set up payouts anytime from Earnings.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const welcome_tour_title = () => `Welcome to your studio`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const welcome_tour_body = () => `This is your home base — create content, upload media, and track what you earn. The setup checklist below walks you through your first steps.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const welcome_tour_cta = () => `Let's go`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_revenue_chart_title = () => `Revenue (Last 14 Days)`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_view_analytics = () => `View all analytics`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const player_preview_label = () => `Preview`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const player_preview_ended = () => `Preview ended`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const subscribe_cta_title = () => `Subscribe to Watch`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const subscribe_cta_description = () => `Subscribe to get access to this content`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const upgrade_cta_title = () => `Upgrade to Watch`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const upgrade_cta_description = () => `Your plan doesn't include this content`


/**
 * @param {{ plans: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const subscribe_cta_included_short = (params) => `Included with ${params.plans}.`


/**
 * @param {{ plans: NonNullable<unknown>, price: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const subscribe_cta_included = (params) => `Included with ${params.plans}, from ${params.price} a month.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const subscribe_cta_see_plans = () => `See plans`


/**
 * @param {{ currentPlan: NonNullable<unknown>, plans: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const plan_cta_not_in_plan_short = (params) => `Not in your ${params.currentPlan} plan. Included with ${params.plans}.`


/**
 * @param {{ currentPlan: NonNullable<unknown>, plans: NonNullable<unknown>, price: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const upgrade_cta_not_in_plan = (params) => `Your ${params.currentPlan} plan doesn't include this. It's included with ${params.plans}, from ${params.price} a month.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const change_plan_cta_title = () => `Change plan to watch`


/**
 * @param {{ currentPlan: NonNullable<unknown>, plansWithPrices: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const change_plan_cta_not_in_plan = (params) => `Your ${params.currentPlan} plan doesn't include this. It's included with ${params.plansWithPrices}.`


/**
 * @param {{ plan: NonNullable<unknown>, price: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const change_plan_cta_plan_with_price = (params) => `${params.plan} (${params.price} a month)`


/**
 * @param {{ upgradePlans: NonNullable<unknown>, downgradePlans: NonNullable<unknown>, currentPlan: NonNullable<unknown>, date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const change_plan_cta_timing = (params) => `${params.upgradePlans} starts straight away; a move to ${params.downgradePlans} starts when your ${params.currentPlan} period ends on ${params.date}.`


/**
 * @param {{ downgradePlans: NonNullable<unknown>, currentPlan: NonNullable<unknown>, date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const change_plan_cta_timing_downgrade = (params) => `A move to ${params.downgradePlans} starts when your ${params.currentPlan} period ends on ${params.date}, and you keep ${params.currentPlan} until then.`


/**
 * @param {{ downgradePlans: NonNullable<unknown>, currentPlan: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const change_plan_cta_timing_downgrade_undated = (params) => `A move to ${params.downgradePlans} starts when your current ${params.currentPlan} period ends, and you keep ${params.currentPlan} until then.`


/**
 * @param {{ samePricePlans: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const change_plan_cta_timing_same_price = (params) => `A switch to ${params.samePricePlans} starts straight away.`


/**
 * @param {{ targetPlan: NonNullable<unknown>, date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const change_plan_cta_moving = (params) => `You're moving to ${params.targetPlan} on ${params.date}, so you can watch this from then.`


/**
 * @param {{ upgradePlans: NonNullable<unknown>, price: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const change_plan_cta_moving_now = (params) => `${params.upgradePlans} includes it now, from ${params.price} a month.`


/**
 * @param {{ currentPlan: NonNullable<unknown>, date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const plan_cta_moving_short = (params) => `Not in your ${params.currentPlan} plan. Yours from ${params.date}.`


/**
 * @param {{ plan: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const plan_names_and_above = (params) => `${params.plan} and above`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const unavailable_cta_title = () => `Not available right now`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const unavailable_cta_description = () => `No plan includes this at the moment.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const members_only_cta_title = () => `Members Only`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const members_only_cta_description = () => `This content is only available to team members`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const content_price_subscribers = () => `Subscription`


/**
 * @param {{ plan: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const content_price_tier_and_above = (params) => `${params.plan} and above`


/**
 * @param {{ plan: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const content_price_tier_only = (params) => `${params.plan} only`


/**
 * @param {{ first: NonNullable<unknown>, second: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const content_price_tier_pair = (params) => `${params.first}, ${params.second}`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const content_price_tier_count = (params) => `${params.count} plans`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const content_price_followers = () => `Followers`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const content_price_team = () => `Team`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const content_price_members = () => `Members`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const content_featured_label = () => `Featured`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const card_kind_portal = () => `Portal`


/**
 * @param {{ kind: NonNullable<unknown>, category: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const card_kicker_category = (params) => `${params.kind} · ${params.category}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const card_cta_watch = () => `Watch`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const card_cta_listen = () => `Listen`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const card_cta_read = () => `Read`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const card_cta_buy = () => `Buy`


/**
 * @param {{ price: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const card_cta_buy_for = (params) => `Buy for ${params.price}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const card_cta_view_portal = () => `Look inside`


/**
 * @param {{ title: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const card_play_here = (params) => `Continue ${params.title}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const card_access_followers = () => `Free for followers`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const card_access_included = () => `Included with membership`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const card_cta_view_profile = () => `View profile`


/**
 * @param {{ title: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const card_progress_label = (params) => `${params.title} progress`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const card_badge_paused = () => `Paused`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const card_note_subscription_ended = () => `Subscription ended`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const card_note_payment_dispute = () => `Payment dispute`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const card_access_reactivate = () => `Reactivate`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const card_access_details = () => `Details`


/**
 * @param {{ price: NonNullable<unknown>, plan: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const card_price_or_plan = (params) => `${params.price} or ${params.plan}`


/**
 * @param {{ minutes: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const card_meta_read_minutes = (params) => `${params.minutes} min read`


/**
 * @param {{ hours: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const card_meta_read_hours = (params) => `${params.hours} hr read`


/**
 * @param {{ hours: NonNullable<unknown>, minutes: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const card_meta_read_hours_minutes = (params) => `${params.hours} hr ${params.minutes} min read`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const card_meta_stages = (params) => `${params.count} stages`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const card_meta_stages_one = (params) => `${params.count} stage`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const card_meta_practices = (params) => `${params.count} practices`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const card_meta_practices_one = (params) => `${params.count} practice`


/**
 * @param {{ title: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const card_meta_next = (params) => `Next · ${params.title}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const settings_title = () => `Settings`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const settings_general = () => `General`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const settings_branding = () => `Branding`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const settings_coming_soon = () => `General settings coming soon.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const settings_error_title = () => `Settings Error`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const settings_error_description = () => `Something went wrong loading settings. Please try again.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const settings_error_back_to_studio = () => `Back to Studio`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const billing_title = () => `Billing`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const billing_manage_stripe = () => `Manage Billing`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const billing_manage_stripe_description = () => `Manage your subscriptions, payment methods and invoices via the Stripe portal. One portal covers every organisation you subscribe to.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const billing_total_revenue = () => `Total Revenue`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const billing_total_purchases = () => `Total Purchases`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const billing_avg_order = () => `Avg Order Value`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const billing_top_content = () => `Top Content by Revenue`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const billing_top_content_empty = () => `No revenue data available yet.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const billing_top_content_empty_description = () => `Revenue data will appear here once you make your first sale.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const billing_top_content_column_title = () => `Title`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const billing_top_content_column_revenue = () => `Revenue`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const billing_top_content_column_purchases = () => `Purchases`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const billing_top_content_note = () => `Course sales, portal sales and subscription payments count towards the totals above but are not listed here.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const billing_fee_description = () => `Codex takes a percentage of each sale and of each subscription payment. Nothing else is billed to this organisation; there is no plan fee.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const billing_gross_kinds_label = () => `Gross by kind`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const billing_error_title = () => `Billing Error`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const billing_error_description = () => `Something went wrong loading billing data. Please try again.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const billing_error_back_to_studio = () => `Back to Studio`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_title = () => `Monetisation`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_description = () => `Payments, tiers, team revenue splits, and the copy on your pricing page.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_connect_title = () => `Stripe Connect`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_connect_description = () => `Connect your Stripe account to receive subscription payouts.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_connect_not_connected = () => `Not connected`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_connect_onboarding = () => `Completing setup…`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_connect_active = () => `Connected`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_connect_restricted = () => `Restricted — action needed`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_connect_start = () => `Connect Stripe Account`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_connect_continue = () => `Continue Setup`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_connect_dashboard = () => `Open Stripe Dashboard`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_connect_charges_enabled = () => `Charges enabled`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_connect_payouts_enabled = () => `Payouts enabled`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_connect_requirements_title = () => `Action required to enable payouts`


/**
 * @param {{ deadline: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_connect_requirements_with_deadline = (params) => `Complete the following by ${params.deadline} to keep payouts enabled:`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_connect_requirements_no_deadline = () => `Complete the following to enable payouts:`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_connect_requirements_errors_summary = () => `Show verification errors`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tiers_title = () => `Subscription Tiers`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tiers_description = () => `Define the tiers your audience can subscribe to.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tiers_empty = () => `No subscription tiers yet.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tiers_empty_description = () => `Create your first tier to start offering subscriptions.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tiers_create = () => `Create Tier`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tiers_edit = () => `Edit Tier`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tiers_delete = () => `Delete Tier`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tiers_delete_confirm = () => `Are you sure you want to delete this tier? This cannot be undone.`


/**
 * @param {{ name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tiers_delete_confirm_named = (params) => `Delete "${params.name}"? Nobody can subscribe to it after this, and it can't be undone.`


/**
 * @param {{ counts: NonNullable<unknown>, name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tier_delete_only_here_one = (params) => `${params.counts} is only in ${params.name}.`


/**
 * @param {{ counts: NonNullable<unknown>, name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tier_delete_only_here_other = (params) => `${params.counts} are only in ${params.name}.`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tier_delete_only_here_more = (params) => `And ${params.count} more`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tier_delete_choice_label_one = () => `What should happen to it?`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tier_delete_choice_label_other = () => `What should happen to them?`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tier_delete_move_one = () => `Move it to other tiers`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tier_delete_move_other = () => `Move them to other tiers`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tier_delete_move_desc_one = () => `Their subscribers get it.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tier_delete_move_desc_other = () => `Their subscribers get them.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tier_delete_move_pick_one = () => `Tick at least one tier to move it to.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tier_delete_move_pick_other = () => `Tick at least one tier to move them to.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tier_delete_keep_one = () => `Keep it subscribers-only, with no tier`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tier_delete_keep_other = () => `Keep them subscribers-only, with no tier`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tier_delete_keep_no_tier_one = () => `Leave it in no tier`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tier_delete_keep_no_tier_other = () => `Leave them in no tier`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tier_delete_keep_desc_one = () => `1 film will be closed until you add it to a tier: only people who bought it and your team can watch.`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tier_delete_keep_desc_other = (params) => `${params.count} films will be closed until you add them to a tier: only people who bought them and your team can watch.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tier_delete_keep_for_sale_one = () => `1 film stays on sale: anyone can still buy it.`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tier_delete_keep_for_sale_other = (params) => `${params.count} films stay on sale: anyone can still buy them.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tier_delete_keep_course_one = () => `The course stays on sale on its own page.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tier_delete_keep_course_other = () => `The courses stay on sale on their own pages.`


/**
 * @param {{ counts: NonNullable<unknown>, tiers: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tier_delete_unaffected_one = (params) => `${params.counts} is also in ${params.tiers}, so it's not affected.`


/**
 * @param {{ counts: NonNullable<unknown>, tiers: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tier_delete_unaffected_other = (params) => `${params.counts} are also in ${params.tiers}, so they're not affected.`


/**
 * @param {{ name: NonNullable<unknown>, tiers: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tier_delete_nothing_only_here = (params) => `Every film and course in ${params.name} is also in ${params.tiers}, so nothing is left without a tier.`


/**
 * @param {{ name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tier_delete_empty = (params) => `${params.name} doesn't include any films or courses.`


/**
 * @param {{ name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tier_delete_refused_title = (params) => `${params.name} can't be deleted while people subscribe to it.`


/**
 * @param {{ name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tier_delete_refused_body_one = (params) => `1 subscription on ${params.name} hasn't ended yet. You can delete it once every subscription on it has ended.`


/**
 * @param {{ count: NonNullable<unknown>, name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tier_delete_refused_body_other = (params) => `${params.count} subscriptions on ${params.name} haven't ended yet. You can delete it once every subscription on it has ended.`


/**
 * @param {{ name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tier_delete_refused_view = (params) => `View ${params.name}'s subscribers`


/**
 * @param {{ name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tier_delete_refused_moving_body_one_one = (params) => `1 subscription on ${params.name} hasn't ended yet, and 1 more subscriber is moving to it at their renewal. You can delete it once every subscription on it has ended.`


/**
 * @param {{ name: NonNullable<unknown>, movers: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tier_delete_refused_moving_body_one_other = (params) => `1 subscription on ${params.name} hasn't ended yet, and ${params.movers} more subscribers are moving to it at their renewal. You can delete it once every subscription on it has ended.`


/**
 * @param {{ count: NonNullable<unknown>, name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tier_delete_refused_moving_body_other_one = (params) => `${params.count} subscriptions on ${params.name} haven't ended yet, and 1 more subscriber is moving to it at their renewal. You can delete it once every subscription on it has ended.`


/**
 * @param {{ count: NonNullable<unknown>, name: NonNullable<unknown>, movers: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tier_delete_refused_moving_body_other_other = (params) => `${params.count} subscriptions on ${params.name} haven't ended yet, and ${params.movers} more subscribers are moving to it at their renewal. You can delete it once every subscription on it has ended.`


/**
 * @param {{ name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tier_delete_moving_title = (params) => `${params.name} can't be deleted yet.`


/**
 * @param {{ date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tier_delete_moving_body_one = (params) => `1 subscriber is moving to this plan at their renewal, on ${params.date}. You can delete it once nobody subscribes to it or is moving to it.`


/**
 * @param {{ count: NonNullable<unknown>, date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tier_delete_moving_body_other = (params) => `${params.count} subscribers are moving to this plan at their renewal, the last on ${params.date}. You can delete it once nobody subscribes to it or is moving to it.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tier_delete_moving_body_undated_one = () => `1 subscriber is moving to this plan at their renewal. You can delete it once nobody subscribes to it or is moving to it.`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tier_delete_moving_body_undated_other = (params) => `${params.count} subscribers are moving to this plan at their renewal. You can delete it once nobody subscribes to it or is moving to it.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tier_delete_close = () => `Close`


/**
 * @param {{ name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tier_delete_impact_failed = (params) => `We couldn't check what's only in ${params.name}, so it can't be deleted yet.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tier_delete_impact_retry = () => `Retry`


/**
 * @param {{ name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tier_delete_only_here_changed = (params) => `Something changed: some films or courses are now only in ${params.name}. Choose what happens to them, then delete again.`


/**
 * @param {{ name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tier_delete_subscribed_meanwhile = (params) => `Someone subscribed to ${params.name} after this opened, so it can't be deleted.`


/**
 * @param {{ name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tiers_edit_aria = (params) => `Edit ${params.name}`


/**
 * @param {{ name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tiers_delete_aria = (params) => `Delete ${params.name}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_feature_requires_connect = () => `Connect a Stripe account to enable subscriptions.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tiers_requires_connect = () => `Complete Stripe Connect setup to create subscription tiers. Tiers stay dormant until charges and payouts are enabled.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tier_name = () => `Tier Name`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tier_description = () => `Description`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tier_price_monthly = () => `Monthly Price (pence)`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tier_price_annual = () => `Annual Price (pence)`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tier_monthly = () => `mo`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tier_annual = () => `yr`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_stats_title = () => `Subscriber Stats`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_stats_total = () => `Total Subscribers`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_stats_active = () => `Active`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_stats_mrr = () => `Monthly Recurring Revenue`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_feature_toggle = () => `Enable Subscriptions`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_feature_toggle_description = () => `Allow customers to subscribe to your organisation.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_save = () => `Save`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_cancel = () => `Cancel`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const subscription_pricing_title = () => `Pricing`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const subscription_pricing_subtitle = () => `Choose a plan that works for you`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_monthly = () => `Monthly`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_annual = () => `Annual`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_per_month = () => `/mo`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_per_year = () => `/yr`


/**
 * @param {{ percent: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_save_percent = (params) => `Save ${params.percent}%`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_subscribe = () => `Subscribe`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_current_plan = () => `Current Plan`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_no_tiers = () => `No subscription plans available yet.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_features_included = () => `What's included`


/**
 * @param {{ tierName: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_all_tier_content = (params) => `Access to all ${params.tierName} content`


/**
 * @param {{ title: NonNullable<unknown>, plans: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_for_content_included = (params) => `${params.title} is included with ${params.plans}.`


/**
 * @param {{ title: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_for_content_none = (params) => `No plan includes ${params.title} right now.`


/**
 * @param {{ title: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_for_content_back = (params) => `Back to ${params.title}`


/**
 * @param {{ title: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_tier_includes_content = (params) => `Includes ${params.title}`


/**
 * @param {{ title: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_tier_excludes_content = (params) => `Doesn't include ${params.title}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const offer_path_tier_who = () => `More than just this course`


/**
 * @param {{ tierName: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const offer_path_tier_everything_else = (params) => `Plus everything else in ${params.tierName}`


/**
 * @param {{ date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_plan_ends_on = (params) => `Plan ends ${params.date}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_payment_failed = () => `Payment failed`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_plan_paused = () => `Plan paused`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_reactivate_plan = () => `Reactivate plan`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_update_payment = () => `Update payment`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_resume_plan = () => `Resume plan`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_manage_plan = () => `Manage plan`


/**
 * @param {{ org: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_refusal_already_subscribed = (params) => `You're already subscribed to ${params.org}.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_refusal_manage_subscription = () => `Manage subscription`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_refusal_plan_gone = () => `That plan is no longer available. We've refreshed the plans below.`


/**
 * @param {{ org: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_refusal_not_taking_subscriptions = (params) => `${params.org} isn't taking subscriptions yet. Please check back later.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_refusal_checkout_problem = () => `We couldn't start checkout. Please try again.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_refusal_checkout_refused = () => `We couldn't start checkout for this plan.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_refusal_change_refused = () => `We couldn't change your plan.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_refusal_change_unconfirmed = () => `We couldn't confirm the change. We've refreshed the page to show your current plan.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_refusal_change_unconfirmed_reload = () => `We couldn't confirm the change. Reload the page to see your current plan.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_refusal_subscription_unknown = () => `We couldn't check your current subscription, so checkout can't start. Reload the page to check again.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_refusal_payment_declined = () => `Payment was declined. Update your payment method and try again.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_refusal_close = () => `Close`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_refusal_change_cancelling = () => `Reactivate your subscription to change plan.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_refusal_change_keep_first = () => `A change to your plan is already set for your renewal. Keep your current plan first, then change.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_refusal_change_interval_while_moving = () => `Your move to a cheaper plan is still set. Change how often you are billed once it has started, or keep your current plan first.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_reactivate_to_change = () => `Reactivate to change plan`


/**
 * @param {{ plan: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_change_title_switch = (params) => `Switch to ${params.plan}`


/**
 * @param {{ plan: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_change_title_upgrade = (params) => `Upgrade to ${params.plan}`


/**
 * @param {{ plan: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_change_title_instead = (params) => `Switch to ${params.plan} instead`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_change_title_billing_month = () => `Switch to monthly billing`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_change_title_billing_year = () => `Switch to annual billing`


/**
 * @param {{ plan: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_change_title_two_steps_month = (params) => `Switch to ${params.plan}, billed monthly`


/**
 * @param {{ plan: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_change_title_two_steps_year = (params) => `Switch to ${params.plan}, billed yearly`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_change_charged_today = () => `Charged today`


/**
 * @param {{ price: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_change_then_month = (params) => `Then ${params.price}/mo`


/**
 * @param {{ price: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_change_then_year = (params) => `Then ${params.price}/yr`


/**
 * @param {{ date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_change_starting = (params) => `starting ${params.date}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_change_credit_note = () => `No charge today. The credit above will apply to your next invoice.`


/**
 * @param {{ currentPlan: NonNullable<unknown>, date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_change_wait = (params) => `You keep ${params.currentPlan} until ${params.date}; nothing is charged today.`


/**
 * @param {{ currentPlan: NonNullable<unknown>, date: NonNullable<unknown>, plan: NonNullable<unknown>, movingTo: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_change_wait_instead = (params) => `You keep ${params.currentPlan} until ${params.date}, then move to ${params.plan} instead of ${params.movingTo}; nothing is charged today.`


/**
 * @param {{ currentPlan: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_change_wait_aside = (params) => `Changed your mind before then? Keep ${params.currentPlan} from this page or from your account.`


/**
 * @param {{ movingTo: NonNullable<unknown>, date: NonNullable<unknown>, plan: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_change_keep_first = (params) => `Upgrading cancels your move to ${params.movingTo} on ${params.date}. ${params.plan} starts straight away, and we'll show you the charge before you confirm.`


/**
 * @param {{ movingTo: NonNullable<unknown>, currentPlan: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_change_move_cancelled = (params) => `Your move to ${params.movingTo} is cancelled. You're on ${params.currentPlan} until you confirm.`


/**
 * @param {{ currentPlan: NonNullable<unknown>, movingTo: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_change_declined_after_keep = (params) => `You're still on ${params.currentPlan}. Your move to ${params.movingTo} was cancelled in the first step, so pick ${params.movingTo} again if you'd still like it.`


/**
 * @param {{ movingTo: NonNullable<unknown>, date: NonNullable<unknown>, currentPlan: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_change_interval_while_moving = (params) => `Your move to ${params.movingTo} is set for ${params.date}. You can change how often you're billed once ${params.movingTo} has started, or keep ${params.currentPlan} first and then switch.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_change_two_steps_lede = () => `This takes two steps:`


/**
 * @param {{ target: NonNullable<unknown>, currentPlan: NonNullable<unknown>, date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_change_two_steps_first = (params) => `Move to ${params.target}. You keep ${params.currentPlan} until ${params.date}, and nothing is charged today.`


/**
 * @param {{ plan: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_change_plan_on_billing_month = (params) => `${params.plan} on monthly billing`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_change_billing_year = () => `yearly billing`


/**
 * @param {{ plan: NonNullable<unknown>, billing: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_change_two_steps_second_to_year = (params) => `Once ${params.plan} has started, switch it to ${params.billing}.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_change_cancel = () => `Cancel`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_change_continue = () => `Continue`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_change_try_again = () => `Try again`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_change_confirm_switch = () => `Confirm switch`


/**
 * @param {{ amount: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_change_confirm_pay = (params) => `Confirm and pay ${params.amount}`


/**
 * @param {{ date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_change_confirm_on = (params) => `Switch on ${params.date}`


/**
 * @param {{ plan: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_change_keep_plan = (params) => `Keep ${params.plan}`


/**
 * @param {{ plan: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_change_start_first_step_month = (params) => `Start with ${params.plan} monthly`


/**
 * @param {{ date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_move_from = (params) => `From ${params.date}`


/**
 * @param {{ date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_move_starts = (params) => `Starts ${params.date}`


/**
 * @param {{ plan: NonNullable<unknown>, date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_move_notice_title = (params) => `Moving to ${params.plan} on ${params.date}`


/**
 * @param {{ currentPlan: NonNullable<unknown>, plan: NonNullable<unknown>, price: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_move_notice_body_month = (params) => `You keep ${params.currentPlan} until then. ${params.plan} is ${params.price} a month after that.`


/**
 * @param {{ currentPlan: NonNullable<unknown>, plan: NonNullable<unknown>, price: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_move_notice_body_year = (params) => `You keep ${params.currentPlan} until then. ${params.plan} is ${params.price} a year after that.`


/**
 * @param {{ currentPlan: NonNullable<unknown>, plan: NonNullable<unknown>, price: NonNullable<unknown>, laterPrice: NonNullable<unknown>, laterDate: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_move_notice_body_later_month = (params) => `You keep ${params.currentPlan} until then. ${params.plan} is ${params.price} a month after that, then ${params.laterPrice} a month from ${params.laterDate}.`


/**
 * @param {{ currentPlan: NonNullable<unknown>, plan: NonNullable<unknown>, price: NonNullable<unknown>, laterPrice: NonNullable<unknown>, laterDate: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_move_notice_body_later_year = (params) => `You keep ${params.currentPlan} until then. ${params.plan} is ${params.price} a year after that, then ${params.laterPrice} a year from ${params.laterDate}.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_move_keep = () => `Keep current plan`


/**
 * @param {{ plan: NonNullable<unknown>, date: NonNullable<unknown>, price: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_move_kept = (params) => `You're staying on ${params.plan}. Your next payment on ${params.date} is ${params.price}.`


/**
 * @param {{ plan: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_move_kept_undated = (params) => `You're staying on ${params.plan}.`


/**
 * @param {{ plan: NonNullable<unknown>, movingTo: NonNullable<unknown>, date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_move_keep_failed = (params) => `We couldn't keep ${params.plan} just now, so your move to ${params.movingTo} is still set for ${params.date}. Please try again.`


/**
 * @param {{ plan: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_move_landed = (params) => `Your move to ${params.plan} has already happened at your renewal, so you're on ${params.plan} now.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_catalogue_eyebrow = () => `Inside the library`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_catalogue_title = () => `A catalogue you'll never finish.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_catalogue_subtitle = () => `Video, audio and writing from every creator here, gathered in one library.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_catalogue_marquee_label = () => `A sample of the catalogue`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_catalogue_kind_video = () => `Video`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_catalogue_kind_audio = () => `Recording`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_catalogue_kind_written = () => `Article`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_catalogue_stats_label = () => `Library at a glance`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_catalogue_stat_titles_one = () => `Title`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_catalogue_stat_titles_other = () => `Titles`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_catalogue_stat_creators_one = () => `Creator`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_catalogue_stat_creators_other = () => `Creators`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_catalogue_stat_hours_one = () => `Hour`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_catalogue_stat_hours_other = () => `Hours`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_catalogue_stat_minutes_one = () => `Minute`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_catalogue_stat_minutes_other = () => `Minutes`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_catalogue_topics_label = () => `Topics`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_catalogue_cta = () => `Browse the catalogue`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const topic_channels_label = () => `Topics`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const topic_channels_previous = () => `Previous topic`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const topic_channels_next = () => `Next topic`


/**
 * @param {{ index: NonNullable<unknown>, total: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const topic_channels_kicker = (params) => `Topic ${params.index} of ${params.total}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const topic_channels_browse = () => `Browse this topic`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const topic_channels_browse_one = () => `Browse 1 piece`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const topic_channels_browse_other = (params) => `Browse ${params.count} pieces`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const topic_channels_video_one = () => `1 video`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const topic_channels_video_other = (params) => `${params.count} videos`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const topic_channels_audio_count = (params) => `${params.count} audio`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const topic_channels_article_one = () => `1 article`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const topic_channels_article_other = (params) => `${params.count} articles`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const topic_channels_type_video = () => `Videos`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const topic_channels_type_audio = () => `Recordings`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const topic_channels_type_article = () => `Articles`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_portals_title = () => `Guided portals`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_portals_subtitle = () => `Structured journeys with a beginning, a middle and an end — each one has its own page.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_portals_rail_label = () => `Guided portals`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_faq_change_plan_q = () => `Can I switch plans later?`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_faq_change_plan_a = () => `Anytime. An upgrade starts straight away and you pay the difference for the rest of the period. A move to a cheaper plan starts when your current period ends, so you keep what you've paid for.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_faq_stop_paying_q = () => `What happens to my access if I stop paying?`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_faq_stop_paying_a = () => `You keep everything through to the end of the period you have already paid for. After that, titles unlocked by your membership lock again — but anything you bought outright stays yours permanently, membership or not.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_faq_not_included_q = () => `Does a membership include everything?`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_faq_not_included_a = () => `Not always. Creators can price individual titles and portals separately, and some titles are free to everyone. Every title shows its own access on its page, so you can see what your plan covers before you commit.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const subscription_badge = () => `Subscriber`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const subscription_manage = () => `Manage Subscriptions`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const subscription_cancel = () => `Cancel Subscription`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const subscription_cancel_reason = () => `Reason for cancelling (optional)`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const subscription_cancel_confirm = () => `Cancel at end of period`


/**
 * @param {{ orgName: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const subscription_cancel_follow_notice = (params) => `Cancelling won't unfollow you. If you follow ${params.orgName}, you'll keep receiving their updates — unfollow from their page if you'd rather not.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const subscription_churn_reason_label = () => `What made you cancel? (optional)`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const subscription_churn_reason_too_expensive = () => `Too expensive`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const subscription_churn_reason_not_enough_content = () => `Not enough content`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const subscription_churn_reason_found_alternative = () => `Found an alternative`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const subscription_churn_reason_not_using_it = () => `Not using it`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const subscription_churn_reason_technical_issues = () => `Technical issues`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const subscription_churn_reason_other = () => `Other`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const subscription_churn_reason_other_required = () => `Tell us more so we can improve.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const subscription_health_banner_past_due_single = () => `A subscription needs attention — update your payment method to keep access.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const subscription_health_banner_paused_single = () => `A subscription is paused. Resume to restore access.`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const subscription_health_banner_multiple = (params) => `${params.count} subscriptions need attention.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const subscription_health_banner_cta_manage = () => `Manage subscriptions`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const subscription_health_banner_cta_update_payment = () => `Update payment`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const subscription_health_banner_cta_resume = () => `Resume`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const subscription_health_banner_dismiss = () => `Dismiss notice`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const subscription_reactivate = () => `Reactivate`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const subscription_change_tier = () => `Change Plan`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const subscription_tier_change_preview_expired = () => `Prices changed — please review again`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const subscription_tier_change_disputed = () => `This plan can't be changed while a payment dispute on it is open.`


/**
 * @param {{ date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const subscription_current_period_ends = (params) => `Current period ends ${params.date}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const subscription_status_active = () => `Active`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const subscription_status_cancelling = () => `Cancelling`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const subscription_status_past_due = () => `Past Due`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const subscription_status_cancelled = () => `Cancelled`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const subscription_no_subscriptions = () => `No active subscriptions.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const subscription_no_subscriptions_description = () => `Browse organisations to find content worth subscribing to.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const subscription_reactivate_confirm = () => `Reactivate Subscription`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const subscription_reactivate_description = () => `Your subscription will continue and you will be billed at the next renewal.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const subscription_update_payment = () => `Update Payment`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const subscription_past_due_message = () => `Your payment method needs to be updated to continue your subscription.`


/**
 * @param {{ date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const subscription_cancelling_message = (params) => `This subscription will end on ${params.date}. You can reactivate to keep your access.`


/**
 * @param {{ plan: NonNullable<unknown>, date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const subscription_move_survives_cancel = (params) => `If you reactivate, you'll still move to ${params.plan} on ${params.date}, as you chose.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const subscription_section_memberships = () => `Memberships`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const subscription_section_courses = () => `Course subscriptions`


/**
 * @param {{ org: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const subscription_course_kind = (params) => `${params.org} · course`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const subscription_update_card = () => `Update card`


/**
 * @param {{ date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const subscription_course_off_sale = (params) => `This course is no longer offered, so your subscription ends on ${params.date}. You keep the course until then and won't be charged again.`


/**
 * @param {{ date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const subscription_course_cancel_note = (params) => `You keep the course until ${params.date}, and you won't be charged again. Your progress is kept if you subscribe again later.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const subscription_course_cancel_error = () => `We couldn't cancel this subscription just now, so it's still active. Please try again.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const subscription_portal_error = () => `We couldn't open your card details just now. Please try again.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const subscription_course_load_error = () => `We couldn't load your course subscriptions. Please try again.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const subscription_disabled_title = () => `Subscriptions Not Available`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const subscription_disabled_description = () => `This organisation does not currently offer subscription plans.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const subscription_checkout_error = () => `Something went wrong starting your subscription. Please try again.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const subscription_load_error = () => `Couldn't load your subscriptions. Please try again.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const subscription_reactivate_error = () => `Couldn't reactivate this subscription. Please try again.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const subscription_resume_error = () => `Couldn't resume this subscription. Please try again.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const subscription_paused_message = () => `Your subscription is paused. Resume to restore access.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const subscription_resume = () => `Resume`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const subscription_success_title = () => `Subscription activated!`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const subscription_success_description = () => `Welcome! Your subscription is now active and you have access to all included content.`


/**
 * @param {{ org: NonNullable<unknown>, tier: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const subscription_duplicate_title = (params) => `You're already subscribed to ${params.org} (${params.tier})`


/**
 * @param {{ course: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const subscription_duplicate_course_title = (params) => `You're already subscribed to ${params.course}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const subscription_duplicate_description = () => `We've cancelled the second subscription and are refunding it.`


/**
 * @param {{ tier: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const subscription_duplicate_change_plan_hint = (params) => `Want ${params.tier} instead? Use Change plan.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const subscription_duplicate_change_plan = () => `Change plan`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const library_search_placeholder = () => `Search your library...`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const library_filter_all_types = () => `All`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const library_filter_video = () => `Video`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const library_filter_audio = () => `Recording`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const library_filter_article = () => `Article`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const library_filter_all_progress = () => `All`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const library_filter_not_started = () => `Not Started`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const library_filter_in_progress = () => `In Progress`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const library_filter_completed = () => `Completed`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const library_filter_all_access = () => `All`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const library_filter_purchased = () => `Purchased`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const library_filter_subscription = () => `Subscription`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const library_filter_membership = () => `Member Access`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const library_filter_free = () => `Free`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const library_filter_followers = () => `Following`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const library_access_badge_purchased = () => `Purchased`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const library_access_badge_subscription = () => `Subscribed`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const library_access_badge_membership = () => `Member`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const library_access_badge_free = () => `Free`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const library_access_badge_followers = () => `Following`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const library_clear_filters = () => `Clear filters`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const library_filters_and_sort = () => `Filters & sort`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const library_apply = () => `Apply`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const library_done = () => `Done`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const library_no_results = () => `No results match your filters`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const library_continue_watching = () => `Continue Watching`


/**
 * @param {{ time: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const library_resume_from = (params) => `Keep watching from ${params.time}`


/**
 * @param {{ time: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const library_resume_listen_from = (params) => `Listen from ${params.time}`


/**
 * @param {{ percent: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const library_resume_read_from = (params) => `Read from ${params.percent}%`


/**
 * @param {{ time: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const library_time_remaining = (params) => `${params.time} left`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const library_resume = () => `Keep watching`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const library_resume_listening = () => `Keep listening`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const library_resume_reading = () => `Keep reading`


/**
 * @param {{ date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const library_access_ends_on = (params) => `Ends ${params.date}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const library_access_subscription_ended = () => `Subscription ended — reactivate`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const library_access_payment_failed = () => `Payment failed — update payment`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const access_paused_dispute_label = () => `Paused: payment dispute`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const access_paused_dispute_title = () => `Access paused`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const access_paused_dispute_purchase = () => `Access is paused while a payment dispute on this purchase is open.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const access_paused_dispute_subscription = () => `Access is paused while a payment dispute on this subscription is open.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const access_contact_support = () => `Contact support`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_title = () => `Media`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_subtitle = () => `Manage your media files and uploads`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_upload_title = () => `Upload Media`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_upload_drop = () => `Drag and drop files here, or`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_upload_browse = () => `browse files`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_upload_hint = () => `Video or audio files. Max 5GB per file.`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_upload_queued = (params) => `${params.count} file(s) queued`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_upload_error = () => `Upload failed. Please try again.`


/**
 * @param {{ name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_upload_rejected_type = (params) => `${params.name} is not a supported file type.`


/**
 * @param {{ name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_upload_rejected_empty = (params) => `${params.name} is empty.`


/**
 * @param {{ name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_upload_rejected_too_large = (params) => `${params.name} is larger than 5 GB, the most one upload can be.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_upload_error_direct = () => `The upload didn't reach storage. Check your connection, then try again.`


/**
 * @param {{ name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_upload_try_again_named = (params) => `Try again: upload ${params.name}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_tray_title = () => `Uploads`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_tray_active = (params) => `${params.count} active`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_tray_done = (params) => `${params.count} done`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_tray_failed = (params) => `${params.count} failed`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_tray_clear = () => `Clear completed`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_tray_queued = () => `Queued`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_tray_finishing = () => `Finishing upload`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_tray_processing = () => `Processing`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_tray_time_left_minutes = (params) => `about ${params.count} min left`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_tray_time_left_soon = () => `less than a minute left`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_tray_cancel = () => `Cancel`


/**
 * @param {{ name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_tray_cancel_named = (params) => `Cancel uploading ${params.name}`


/**
 * @param {{ name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_tray_remove_named = (params) => `Remove ${params.name}`


/**
 * @param {{ name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_tray_rename_label = (params) => `Title for ${params.name}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_tray_rename_failed = () => `Couldn't save that title. The saved one is back.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_tray_create_content = () => `Create content from this`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_tray_view = () => `View`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_tray_unsupported = () => `Not supported`


/**
 * @param {{ name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_tray_dismiss_named = (params) => `Dismiss ${params.name}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_drop_title = () => `Drop to upload`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_drop_title_one = () => `Drop 1 file to upload`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_drop_title_many = (params) => `Drop ${params.count} files to upload`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_drop_sub = () => `Video or audio · up to 5 GB each · titles come from the file names, and you can rename them as they upload`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_status_uploading = () => `Uploading`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_status_uploaded = () => `Uploaded`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_status_processing = () => `Processing`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_status_ready = () => `Ready`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_status_failed = () => `Failed`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_status_stopped = () => `Stopped`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_status_waiting = () => `Waiting`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_tile_starting = () => `Starting`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_tile_upload_elsewhere = () => `On another device`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_tile_waiting_service_step = () => `Waiting for the service`


/**
 * @param {{ time: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_tile_waiting_service = (params) => `Our processing service is busy or starting up. We'll try again automatically in ${params.time}; you don't need to do anything.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_tile_waiting_service_later = () => `Our processing service is busy or starting up. We'll keep trying automatically; you don't need to do anything.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_tile_waiting_config_step = () => `Waiting for a fix`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_tile_waiting_config = () => `Our processing service needs attention. We've told the team and will process this as soon as it's fixed.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_tile_queued_step = () => `Waiting for a transcoder`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_tile_queued = () => `Our processing service is starting a machine for this, which can take a few minutes after an update. It will begin on its own; you don't need to do anything.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_tile_queued_overdue = () => `This is taking longer than usual: our processing service hasn't got a machine free. We've told the team; it will begin on its own.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_tile_stopped = () => `The upload stopped before it finished. Upload the file again.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_tile_failed_internal = () => `Something went wrong on our side while processing this file.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_tile_failed_timeout = () => `Processing took too long.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_tile_failed_file = () => `We couldn't process this file. It may be damaged or in a format we don't support. Upload a new copy.`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_tile_failed_exhausted = (params) => `We tried ${params.count} times without success. Upload the file again; if it keeps failing, contact support.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_tile_try_again = () => `Try again`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_tile_tries_left_one = () => `1 try left`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_tile_tries_left = (params) => `${params.count} tries left`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_tile_retry_failed = () => `We couldn't start another try. Refresh the page and try again.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_tile_retry_rate_limited = () => `Too many tries in a row. Wait a minute, then try again.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_live_live = () => `Live`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_live_reconnecting = () => `Reconnecting`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_live_polling = () => `Updates every minute`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_live_stopped = () => `Reload for live updates`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_live_paused = () => `Live progress paused`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_live_resume = () => `Refresh`


/**
 * @param {{ title: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_announce_ready = (params) => `${params.title} is ready.`


/**
 * @param {{ title: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_announce_failed = (params) => `${params.title} couldn't be processed.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_empty = () => `No media files yet`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_empty_description = () => `Upload a video or audio file — we transcode it for streaming, then you attach it to content and publish.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_empty_cta = () => `Upload media`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_delete_title = () => `Delete Media`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_delete_button = () => `Delete`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_edit_title = () => `Edit Media`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_type_video = () => `Video`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_type_audio = () => `Audio`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_chip_in_use = (params) => `In use by ${params.count}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_chip_not_in_use = () => `Not in use`


/**
 * @param {{ count: NonNullable<unknown>, live: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_chip_label_live = (params) => `In use by ${params.count}, ${params.live} published. Show where`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_chip_label_drafts = (params) => `In use by ${params.count}, drafts only. Show where`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_uses_where_title = () => `Where it’s used`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_uses_published = () => `Published`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_uses_drafts = () => `Drafts`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_uses_hidden_one = () => `And 1 more you can’t open. It’s a draft, so it doesn’t stop a delete.`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_uses_hidden = (params) => `And ${params.count} more you can’t open. They’re drafts, so they don’t stop a delete.`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_uses_capped = (params) => `And ${params.count} more not listed here.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_uses_checking = () => `Checking where it’s used…`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_uses_failed = () => `We couldn’t check where this is used.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_uses_none_now = () => `Nothing uses it any more, so it can be deleted.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_uses_foot_live = () => `It can be deleted once nothing published uses it. Drafts don’t stop a delete.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_uses_foot_drafts = () => `Only drafts use it, so it can be deleted. They’d show “media missing” until you choose another media item.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_use_replace = () => `Replace`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_use_open = () => `Open`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_use_ask_admin = () => `Ask an admin`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_use_ask_creator = () => `Ask its creator`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_use_new_tab = () => `(opens in a new tab)`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_use_intro_title = () => `Intro video`


/**
 * @param {{ org: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_use_where_intro = (params) => `${params.org} home page`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_use_where_course = () => `Course page`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_use_where_course_draft = () => `Draft course page`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_use_where_film_published = () => `Published film`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_use_where_audio_published = () => `Published audio`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_use_where_film_draft = () => `Draft film`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_use_where_audio_draft = () => `Draft audio`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_use_where_thumbnail = () => `Its thumbnail is a frame of this video`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_use_where_bought_film = () => `Off sale · people who bought it can still watch`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_use_where_bought_audio = () => `Off sale · people who bought it can still listen`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_why_film_one = () => `a published film`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_why_film = (params) => `${params.count} published films`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_why_audio_one = () => `a published audio item`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_why_audio = (params) => `${params.count} published audio items`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_why_bought_film_one = () => `a film people have bought`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_why_bought_film = (params) => `${params.count} films people have bought`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_why_bought_audio_one = () => `an audio item people have bought`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_why_bought_audio = (params) => `${params.count} audio items people have bought`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_why_course_one = () => `a course page`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_why_course = (params) => `${params.count} course pages`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_why_intro_one = () => `your intro video`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_why_intro = (params) => `${params.count} intro videos`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_why_more = (params) => `${params.count} more published uses`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_why_something = () => `something published`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_delete_check_failed = () => `We couldn’t check where this is used, so it can’t be deleted yet.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_delete_check_rate_limited = () => `Too many checks in a row, so it can’t be deleted yet. Wait a minute, then try again.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_delete_blocked_title = () => `This can’t be deleted yet.`


/**
 * @param {{ uses: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_delete_blocked_body = (params) => `It’s used by ${params.uses}. Choose another media item in each place, then you can delete it.`


/**
 * @param {{ uses: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_delete_blocked_body_one = (params) => `It’s used by ${params.uses}. Choose another media item there, then you can delete it.`


/**
 * @param {{ uses: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_delete_blocked_body_thumbnail = (params) => `It’s the thumbnail of ${params.uses}. Choose another thumbnail in each place, then you can delete it.`


/**
 * @param {{ uses: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_delete_blocked_body_thumbnail_one = (params) => `It’s the thumbnail of ${params.uses}. Choose another thumbnail there, then you can delete it.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_delete_why_disabled = () => `Delete turns on when nothing published uses it.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_delete_recheck = () => `Replace opens in a new tab. This list checks again when you come back.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_delete_check_now = () => `Check now`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_delete_drafts_title_one = () => `It’s used by 1 draft.`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_delete_drafts_title = (params) => `It’s used by ${params.count} drafts.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_delete_drafts_body_one = () => `If you delete it, it will show “media missing” until you choose another media item. Nobody else can see drafts.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_delete_drafts_body = () => `If you delete it, they’ll show “media missing” until you choose another media item. Nobody else can see drafts.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_delete_drafts_body_thumbnail_one = () => `If you delete it, it will lose its thumbnail after 30 days until you choose another. Nobody else can see drafts.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_delete_drafts_body_thumbnail = () => `If you delete it, they’ll lose their thumbnail after 30 days until you choose another. Nobody else can see drafts.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_delete_unused_title = () => `It isn’t used anywhere.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_delete_unused_body = () => `It leaves your library straight away.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_delete_kept = () => `If you delete it by mistake, contact support within 30 days and we can bring it back.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_delete_refused_title = () => `It wasn’t deleted.`


/**
 * @param {{ title: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_delete_refused_live_named = (params) => `Since you opened this, “${params.title}” was published, so something published now uses it. Choose another media item there, then you can delete it.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_delete_refused_live = () => `Since you opened this, something published started using it. Choose another media item there, then you can delete it.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_delete_refused_draft = () => `It was added to a draft since you opened this. Check the list, then delete again if you’re sure.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_delete_refused_changed = () => `Where it’s used changed since you opened this. Check the list, then delete again if you’re sure.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_delete_failed = () => `We couldn’t delete it. Nothing has changed. Try again in a moment.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_delete_failed_rate_limited = () => `Too many deletes in a row. Nothing has changed. Wait a minute, then try again.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_delete_already_gone = () => `It was already deleted.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_delete_toast_drafts_one = () => `Deleted. 1 draft needs a new media item.`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_delete_toast_drafts = (params) => `Deleted. ${params.count} drafts need a new media item.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_delete_toast_drafts_thumbnail_one = () => `Deleted. 1 draft needs a new thumbnail.`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_delete_toast_drafts_thumbnail = (params) => `Deleted. ${params.count} drafts need a new thumbnail.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_delete_toast_show_one = () => `Show it`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_delete_toast_show = () => `Show them`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const transcoding_step_downloading = () => `Downloading source`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const transcoding_step_probing = () => `Analysing media`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const transcoding_step_mezzanine = () => `Creating archive copy`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const transcoding_step_loudness = () => `Measuring loudness`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const transcoding_step_encoding_variants = () => `Encoding quality variants`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const transcoding_step_preview = () => `Generating preview`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const transcoding_step_thumbnails = () => `Extracting thumbnails`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const transcoding_step_waveform = () => `Generating waveform`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const transcoding_step_uploading_outputs = () => `Uploading outputs`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const transcoding_step_finalizing = () => `Finalising`


/**
 * @param {{ date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_created = (params) => `Created ${params.date}`


/**
 * @param {{ size: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_size = (params) => `${params.size}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_error_title = () => `Media Error`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_error_description = () => `Something went wrong loading media. Please try again.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_error_back_to_studio = () => `Back to Studio`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_title = () => `Content`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_create = () => `Create Content`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_empty_title = () => `Make your first piece`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_first_uploads = (params) => `You have ${params.count} uploads that aren't used anywhere yet.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_first_uploads_one = () => `You have an upload that isn't used anywhere yet.`


/**
 * @param {{ title: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_first_from_this = (params) => `Start a piece from “${params.title}”`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_first_from_upload = () => `Create from an upload`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_first_write_article = () => `Write an article`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_empty_how = () => `Create a content page, attach your media, then publish it to your audience.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_col_actions = () => `Actions`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_status_published = () => `Published`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_status_draft = () => `Draft`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_error_title = () => `Content Error`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_error_description = () => `Something went wrong loading content. Please try again.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_error_back_to_studio = () => `Back to Studio`


/**
 * @param {{ name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const creator_view_profile = (params) => `View ${params.name}'s profile`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const creator_content_count = (params) => `${params.count} content items`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const creator_content_count_one = () => `1 content item`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const creator_drawer_latest = () => `Latest Release`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const creator_drawer_view_profile = () => `View Full Profile`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const creator_drawer_no_content = () => `No content published yet`


/**
 * @param {{ date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const creator_drawer_joined = (params) => `Joined ${params.date}`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const creator_drawer_content_items = (params) => `${params.count} content items`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const creator_drawer_content_items_one = () => `1 content item`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const creator_drawer_also_on = () => `Also on`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const creator_drawer_role_owner = () => `Owner`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const creator_drawer_role_admin = () => `Admin`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const creator_drawer_role_creator = () => `Creator`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const creator_visit_website = () => `Visit website`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const creator_visit_twitter = () => `Visit Twitter`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const creator_visit_youtube = () => `Visit YouTube`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const creator_visit_instagram = () => `Visit Instagram`


/**
 * @param {{ name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const creator_profile_title = (params) => `${params.name} | Revelations Creators`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const creator_profile_bio_default = () => `Independent creator sharing transformative content`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const creator_profile_latest_content = () => `Latest Content`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const creator_profile_organizations = () => `Organizations`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const creator_profile_organizations_subtitle = () => `Creates content for these organizations`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const creator_profile_no_content = () => `No content published yet`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const creator_profile_no_content_description = () => `This creator hasn't published any content yet.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const creator_profile_follow = () => `Follow`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const creator_profile_stat_content = (params) => `${params.count} Content Items`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const creator_profile_stat_orgs = (params) => `${params.count} Organizations`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const creator_profile_role_creator = () => `Creator`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const creator_profile_org_content_count = (params) => `${params.count} content items`


/**
 * @param {{ name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const creator_profile_view_on_org = (params) => `View on ${params.name}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const errors_resource_not_found = () => `The resource you're looking for doesn't exist or has been moved.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const errors_unauthorized = () => `Unauthorized`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const errors_login_required = () => `You must be signed in to access this resource.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const errors_login = () => `Sign In`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const errors_browse_discover = () => `Browse Discover`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const errors_try_again_later = () => `Something went wrong. Please try again later.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_title = () => `Branding`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_description = () => `Customize your organization's visual identity.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_loading = () => `Loading your brand…`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_load_failed = () => `We couldn't load your brand settings. Nothing here can be edited until they load. Your saved brand is unchanged, and the preview shows it as it is.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_load_failed_again = () => `We still couldn't load your brand settings. If it keeps failing, reload the page. Your saved brand is unchanged.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_load_retry_ok = () => `Brand settings loaded.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_title = () => `Hero text`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_description = () => `The title and subheading shown on your organization's home page hero.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_name_label = () => `Organization name`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_subheading_label = () => `Hero subheading`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_subheading_placeholder = () => `A short tagline shown beneath your organization name`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_film_hint = () => `A film on your landing page that introduces your org. Pick one from your media library.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_film_label = () => `Film`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_film_choose = () => `Choose a film`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_film_empty = () => `No film yet. Visitors see the hero without one.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_film_upload_lead = () => `Not in your library yet?`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_film_upload_link = () => `Upload it in Media`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_film_upload_tail = () => `It shows up here when it has finished processing.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_film_plays_full = () => `Visitors can watch the whole film.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_film_plays_preview = () => `Visitors see a 30-second preview. This film is part of paid content, so the whole film stays for people who have bought it.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_film_none_paid = () => `Visitors won't see this film. It is part of paid content and has no preview to show.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_film_none_not_ready = () => `Visitors won't see this film until it has finished processing.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_film_none_not_video = () => `Visitors won't see this. It isn't a video, so pick a video instead.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_film_none_creator_left = () => `Visitors won't see this film. The person who uploaded it is no longer on your team, so pick another.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_film_none_failed = () => `Visitors won't see this film. It couldn't be processed, so pick another or upload it again.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_film_none_other = () => `Visitors won't see this film.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_film_change = () => `Change film`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_film_keep = () => `Keep this film`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_film_remove = () => `Remove from landing`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_film_remove_note = () => `Removing takes the film off your landing page. It stays in your media library.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_film_load_failed = () => `Couldn't load your film.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_film_save_failed = () => `Couldn't save the film. Try again.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_intro = () => `Pick what your front page is for and the hero sets everything else to match. Every choice stays changeable, and your current hero is kept until you save.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_try = () => `Try the new hero`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_purpose_label = () => `What is the front page for?`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_unchanged = () => `As the purpose sets it`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_changed = (params) => `${params.count} changed from the purpose`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_reset = () => `Reset to purpose`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_back_classic = () => `Back to the classic hero`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_auto = () => `Auto`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_on = () => `On`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_off = () => `Off`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_none = () => `None`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_purpose_consume_watch = () => `Get people watching`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_purpose_consume_listen = () => `Get people listening`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_purpose_consume_read = () => `Get people reading`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_purpose_consume_hint = () => `Your newest piece, one tap away`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_purpose_grow = () => `Grow members`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_purpose_grow_hint = () => `Join, and what it includes`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_purpose_intro = () => `Introduce yourself`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_purpose_intro_hint = () => `Who you are and why`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_purpose_library = () => `Show the whole library`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_purpose_library_hint = () => `Search and browse first`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_purpose_follow = () => `Build a following`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_purpose_follow_hint = () => `Free pieces and a follow`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_purpose_spotlight = () => `Spotlight something`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_purpose_spotlight_hint = () => `One piece, gently`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_group_arrangement = () => `Arrangement`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_group_background = () => `Background`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_group_words = () => `Words`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_group_buttons = () => `Buttons`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_group_spotlight = () => `Spotlight & proof`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_group_feeling = () => `Feeling`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_field_comp = () => `Composition`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_comp_statement = () => `Statement`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_comp_centre = () => `Centre stage`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_comp_showcase = () => `Showcase`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_comp_split = () => `Split`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_comp_billboard = () => `Billboard`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_comp_showreel = () => `Showreel`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_field_align = () => `Alignment`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_align_start = () => `Start`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_align_center = () => `Centre`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_align_end = () => `End`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_field_height = () => `Height`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_height_full = () => `Full screen`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_height_tall = () => `Tall`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_height_compact = () => `Compact`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_field_bg = () => `Background`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_bg_shader = () => `Brand shader`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_bg_film = () => `Film loop`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_bg_gradient = () => `Gradient`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_bg_pattern = () => `Pattern`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_bg_plain = () => `Plain`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_field_veil = () => `Veil`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_veil_auto = () => `Shaped`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_veil_soft = () => `Soft`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_veil_strong = () => `Strong`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_field_ambient = () => `Ambient motion`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_ambient_drift = () => `Slow drift`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_ambient_still = () => `Still`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_field_grain = () => `Grain`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_field_lead = () => `Lead with`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_lead_both = () => `Logo + name`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_lead_logo = () => `Logo only`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_lead_name = () => `Name only`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_field_logo = () => `Logo size`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_logo_s = () => `S`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_logo_m = () => `M`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_logo_l = () => `L`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_field_line = () => `Supporting line`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_line_desc = () => `Description`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_field_search = () => `Search box`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_field_main = () => `Main button`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_main_explore = () => `Explore`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_main_join = () => `Join`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_main_film = () => `Our film`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_main_follow = () => `Follow`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_field_second = () => `Second button`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_second_auto = () => `Film or Explore`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_field_micro = () => `Line under the button`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_field_bstyle = () => `Button style`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_bstyle_solid = () => `Solid`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_bstyle_outline = () => `Outline`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_bstyle_pill = () => `Pill`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_bstyle_link = () => `Text + arrow`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_field_spot = () => `Spotlight`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_spot_featured = () => `Featured piece`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_spot_latest = () => `Latest piece`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_spot_film = () => `Our film`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_field_proof = () => `Proof`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_proof_facts = () => `Facts line`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_proof_shelf = () => `Shelf`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_field_type = () => `Title style`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_type_classic = () => `Classic`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_type_expressive = () => `Expressive`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_type_caps = () => `Spaced caps`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_type_oversized = () => `Oversized`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_field_accent = () => `Accent`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_accent_underline = () => `Underline`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_accent_highlight = () => `Highlight`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_field_entrance = () => `Entrance`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_entrance_rise = () => `Rise`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_entrance_reveal = () => `Reveal`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_entrance_fade = () => `Fade`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_combine_title = () => `Combine`


/**
 * @param {{ preset: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_combine_lede = (params) => `Build on ${params.preset}: mix in a second effect, add finishing layers, frame it. Every hero layout uses it.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_combine_second = () => `Mix in a second effect`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_combine_second_none = () => `None`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_combine_blend = () => `How they meet`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_combine_blend_mix = () => `Even mix`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_combine_blend_mix_desc = () => `Half of each, evenly.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_combine_blend_screen = () => `Add light`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_combine_blend_screen_desc = () => `Both glow: where they meet, their light adds up.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_combine_blend_multiply = () => `Darken`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_combine_blend_multiply_desc = () => `Only what is dark in both stays dark.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_combine_blend_difference = () => `Invert`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_combine_blend_difference_desc = () => `Where they cross, the colours flip.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_combine_blend_smoke_key = () => `Through the smoke`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_combine_blend_smoke_key_desc = () => `The second shows where the first is dark.`


/**
 * @param {{ preset: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_combine_strength = (params) => `Strength of ${params.preset}`


/**
 * @param {{ preset: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_combine_tune = (params) => `Tune ${params.preset}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_combine_tune_hint = () => `Its own settings, the same ones it has as the main effect.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_combine_layers = () => `Finishing layers`


/**
 * @param {{ count: NonNullable<unknown>, max: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_combine_layers_count = (params) => `${params.count} of ${params.max}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_combine_layers_hint = () => `Drawn top to bottom, each over the whole picture.`


/**
 * @param {{ max: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_combine_layers_empty = (params) => `No layers yet. Add film grain, halftone, a light leak and more, up to ${params.max}.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_combine_layers_add = () => `Add a layer`


/**
 * @param {{ max: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_combine_layers_full = (params) => `${params.max} layers is the most: each one is drawn over the whole picture, so more would slow phones. Remove one to add another.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_combine_layers_too_long = () => `The list is as long as a brand can save: remove a layer or a retired item to add or change one.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_combine_layer_in_use = () => `In use`


/**
 * @param {{ layer: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_combine_layer_strength = (params) => `${params.layer} strength`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_combine_layer_still = () => `Left out for visitors who ask for less motion.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_combine_retired = () => `Retired, not drawn`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_combine_retired_surface = () => `Showreel only, not drawn here`


/**
 * @param {{ max: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_combine_retired_over_cap = (params) => `Past the ${params.max}, not drawn`


/**
 * @param {{ item: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_combine_remove = (params) => `Remove ${params.item}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_combine_frame = () => `Frame`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_combine_frame_shader_only = () => `Shader only`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_combine_frame_shader_only_desc = () => `Just the picture.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_combine_frame_through_name = () => `Through the name`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_combine_frame_through_name_desc = () => `The picture shows only inside the letters of your name.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_combine_frame_name_glows = () => `Name glows`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_combine_frame_name_glows_desc = () => `The picture dims and your name glows out of it.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_combine_frame_no_name = () => `Your logo leads alone, so there is no name to frame: it draws as Shader only.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_layer_grain = () => `Film grain`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_layer_grain_desc = () => `Fine grain that moves, like film stock.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_layer_halftone = () => `Halftone print`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_layer_halftone_desc = () => `Printed dots in your colour.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_layer_crt = () => `Scanlines`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_layer_crt_desc = () => `An old screen: curved glass and lines.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_layer_chroma = () => `Colour split`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_layer_chroma_desc = () => `Colour edges pull apart around the pointer.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_layer_glitch = () => `Signal glitch`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_layer_glitch_desc = () => `Bands slip in short bursts, at most 3 a second.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_layer_leak = () => `Light leak`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_layer_leak_desc = () => `Warm light drifts in from the edges.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_layer_duotone = () => `Brand duotone`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_layer_duotone_desc = () => `Two of your colours, by light and dark.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_layer_dither = () => `Brand dither`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_layer_dither_desc = () => `Your four colours in a pixel pattern.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_layer_ink = () => `Ink edges`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_layer_ink_desc = () => `Outlines drawn in your colour.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_layer_glow = () => `Glow`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_layer_glow_desc = () => `The brightest parts bloom.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_layer_mosaic = () => `Mosaic`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_layer_mosaic_desc = () => `Big soft pixels.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_layer_liquid = () => `Liquid pointer`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_layer_liquid_desc = () => `The picture swirls under the pointer.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_layer_reeded = () => `Reeded glass`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_layer_reeded_desc = () => `Seen through fluted glass.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_layer_monotone = () => `Brand monotone`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_layer_monotone_desc = () => `One colour of yours, by light.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_group_showreel = () => `Showreel`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_showreel_lede = () => `How your film and featured pieces play through the shader.`


/**
 * @param {{ purpose: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_showreel_auto_note = (params) => `${params.purpose} plays your film and pieces as a Showreel.`


/**
 * @param {{ value: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_resolved_hint = (params) => `Your page shows “${params.value}” instead.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_needs_shader = () => `Drawn by the shader. Choose one in Hero Effects to see it.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_field_reel_layout = () => `Layout`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_reel_layout_corner = () => `Corner`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_reel_layout_wide = () => `Wide title`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_reel_layout_name = () => `Name window`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_field_reel_peek = () => `Featured`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_reel_peek_off = () => `Hero fills the screen`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_reel_peek_on = () => `Peeking above the fold`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_field_reel_pointer = () => `Pointer`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_reel_pointer_liquid = () => `Liquid`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_reel_pointer_smoke = () => `Smoke`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_reel_pointer_glitch = () => `Glitch`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_field_reel_trans = () => `Between pieces`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_reel_trans_burn = () => `Smoke burn`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_reel_trans_liquid = () => `Liquid`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_reel_trans_glitch = () => `Glitch`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_reel_trans_light_leak = () => `Light leak`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_field_reel_surface = () => `Over every piece`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_reel_surface_duotone = () => `Duotone`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_reel_surface_colour = () => `Your colour`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_reel_surface_grain = () => `Film grain`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_field_reel_push = () => `Pictures`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_reel_push_on = () => `Push in slowly`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_reel_push_off = () => `Hold still`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_field_reel_band = () => `Shader band`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_reel_band_under = () => `Under the words`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_reel_band_fade = () => `Fade`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_reel_band_edges = () => `All round`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_reel_band_hint = () => `Where the shader meets a landscape picture or film. A portrait one sits on the right with no band, and the Name layout has none.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_reel_main_hint = () => `On the Showreel, Join or Explore sits at the top beside Follow. The other choices put no button there.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_reel_proof_hint = () => `On the Showreel, Facts reads at the top, and Shelf shows as Facts.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_field_reel_edge = () => `Text over footage`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_reel_edge_shadow = () => `Shadow`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_reel_edge_outline = () => `Outline`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_reel_ink_warning_title = () => `A hero text colour is hard to read over film`


/**
 * @param {{ ratio: NonNullable<unknown>, floor: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_reel_ink_warning_light = (params) => `On your light theme's background it reaches ${params.ratio}:1, and text this size needs ${params.floor}:1.`


/**
 * @param {{ ratio: NonNullable<unknown>, floor: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_reel_ink_warning_dark = (params) => `On your dark theme's background it reaches ${params.ratio}:1, and text this size needs ${params.floor}:1.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_reel_ink_warning_fix = () => `Over footage, Shadow shifts it just enough to read; Outline keeps your colour and adds an outline. Everywhere else it stays as you set it.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_field_reel_opening = () => `Opening`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_reel_opening_name = () => `Through the letters`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_field_reel_film = () => `Into the film`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_reel_film_name = () => `Through the letters`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_reel_letters_hint = () => `Through the letters means through the big title, or through your name on the Name window.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_reel_film_smoke = () => `Smoke parts`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_reel_film_liquid = () => `Liquid`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_field_reel_loop = () => `At the end`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_reel_loop_on = () => `Loop and move on`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_hero_reel_loop_off = () => `Stop on the last piece`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_logo_title = () => `Logo`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_logo_description = () => `Upload your organization logo. Displayed in navigation and public pages.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_logo_upload = () => `Upload Logo`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_logo_delete = () => `Remove Logo`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_logo_delete_confirm = () => `Are you sure you want to remove the logo?`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_color_title = () => `Brand Colors`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_color_description = () => `Choose colors for buttons, links, and accents across your platform.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_color_primary = () => `Primary Color`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_color_secondary = () => `Secondary Color`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_color_accent = () => `Accent Color`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_color_clear = () => `Clear`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_typography_title = () => `Typography`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_typography_description = () => `Choose fonts for your platform. Leave as default to use the system font.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_typography_body = () => `Body Font`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_typography_heading = () => `Heading Font`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_typography_default = () => `Platform Default (Inter)`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_shape_title = () => `Shape & Spacing`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_shape_description = () => `Control the border radius and spacing density across your platform.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_shape_radius = () => `Border Radius`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_shape_radius_sharp = () => `Sharp`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_shape_radius_rounded = () => `Round`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_shape_density = () => `Spacing Density`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_shape_density_compact = () => `Compact`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_shape_density_spacious = () => `Spacious`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_save = () => `Save Changes`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_saved = () => `Branding updated successfully.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const branding_error = () => `Failed to update branding.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_form_edit_title = () => `Edit Content`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_form_slug_label = () => `Slug`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_form_slug_placeholder = () => `content-url-slug`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_form_slug_checking = () => `Checking availability…`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_form_slug_available = () => `Slug is available`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_form_slug_taken = () => `This slug is already taken`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_form_visibility_label = () => `Visibility`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_form_price_label = () => `Price`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_form_price_placeholder = () => `0.00`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_form_price_help = () => `Leave at £0.00 for free content`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_form_delete_confirm_title = () => `Delete Content`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_form_delete_confirm_description = () => `Are you sure you want to delete this content? This action cannot be undone.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_form_delete_success = () => `Content deleted successfully`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_form_create_error = () => `Failed to create content`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_form_update_error = () => `Failed to update content`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_form_delete_error = () => `Failed to delete content`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_form_publish = () => `Publish`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_form_unpublish = () => `Unpublish`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_form_publish_success = () => `Content published successfully`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_form_unpublish_success = () => `Taken off sale. People who bought it keep it.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_form_publish_error = () => `Failed to publish content`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_form_unpublish_error = () => `Failed to unpublish content`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_form_status_label = () => `Status`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_form_visibility_public = () => `Public`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_form_visibility_private = () => `Private`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_form_visibility_members_only = () => `Members Only`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_form_visibility_purchased_only = () => `Purchased Only`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_form_back_to_content = () => `Back to Content`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_form_body_label = () => `Content Body`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_form_media_required = () => `A media item is required for video and audio content`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_form_body_required = () => `Content body is required for articles`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_form_media_hint = () => `No ready media available. Upload files in the Media library first.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_picker_search = () => `Search media...`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_picker_clear = () => `Remove media`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_picker_empty_title = () => `No media available`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_picker_no_results = () => `No media matches your search`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_picker_title_video = () => `Choose a video`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_picker_title_audio = () => `Choose audio`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_picker_title_any = () => `Choose media`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_picker_lead_video = () => `Only videos can go here.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_picker_lead_audio = () => `Only audio can go here.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_picker_lead_any = () => `A video or an audio file can go here.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_picker_lead_ready = () => `Only media that's ready to play is shown.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_picker_segment_all = () => `All`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_picker_upload_video = () => `Upload a new video`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_picker_upload_audio = () => `Upload new audio`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_picker_upload_any = () => `Upload a new file`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_picker_upload_hint = () => `It's attached straight away. Publishing waits until it's ready.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_picker_upload_wrong_type = () => `That file can't go here, so it's uploading to your library only.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_picker_upload_waiting = () => `Waiting to upload`


/**
 * @param {{ pct: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_picker_uploading = (params) => `Uploading · ${params.pct}%`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_picker_upload_discard = () => `Discard upload`


/**
 * @param {{ name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_picker_upload_discard_named = (params) => `Discard upload ${params.name}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_picker_chosen_gone = () => `This media was deleted, or isn't yours to use.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_picker_chosen_failed = () => `Couldn't load the chosen media.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_picker_change = () => `Change`


/**
 * @param {{ name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_picker_change_named = (params) => `Change ${params.name}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_picker_list_failed = () => `Couldn't load your media. Your files are safe.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_picker_list_stale = () => `Couldn't refresh this list. It may be out of date.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_picker_more_failed = () => `Couldn't load more. Try again.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_picker_clear_search = () => `Clear search`


/**
 * @param {{ title: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_picker_selected = (params) => `Selected: ${params.title}`


/**
 * @param {{ name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_picker_ready_named = (params) => `${params.name} is ready`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_picker_open_library = () => `Open library`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_picker_attach = () => `Attach`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_edit_title_label = () => `Title`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_edit_description_label = () => `Description`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_edit_description_placeholder = () => `Add a description...`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_edit_save = () => `Save Changes`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_filter_all_types = () => `All Types`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_filter_all_status = () => `All Status`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_breadcrumb_root = () => `Studio`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_command_bar_label = () => `Media library actions`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_library_scope = () => `Your uploads. Only you can see these. Attach them to content, portals or your brand.`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_library_items = (params) => `${params.count} items`


/**
 * @param {{ size: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_library_count_one = (params) => `1 item · ${params.size}`


/**
 * @param {{ count: NonNullable<unknown>, size: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_library_count = (params) => `${params.count} items · ${params.size}`


/**
 * @param {{ shown: NonNullable<unknown>, total: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_library_count_narrowed = (params) => `${params.shown} of ${params.total}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_attention_title_one = () => `1 needs attention.`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_attention_title = (params) => `${params.count} need attention.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_attention_failed_one = () => `1 failed to process`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_attention_failed = (params) => `${params.count} failed to process`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_attention_stopped_one = () => `1 upload stopped before it finished`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_attention_stopped = (params) => `${params.count} uploads stopped before they finished`


/**
 * @param {{ failed: NonNullable<unknown>, stopped: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_attention_both = (params) => `${params.failed}, and ${params.stopped}.`


/**
 * @param {{ detail: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_attention_single = (params) => `${params.detail}.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_attention_show = () => `Show them`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_search_label = () => `Search media`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_search_placeholder = () => `Search titles and descriptions…`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_search_clear = () => `Clear search`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_filter_all = () => `All`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_filter_any = () => `Any`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_filter_type_label = () => `Type`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_filter_status_label = () => `Status`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_filter_status_attention = () => `Needs attention`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_filter_usage_label = () => `Usage`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_filter_usage_used = () => `In use`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_filter_usage_unused = () => `Unused`


/**
 * @param {{ label: NonNullable<unknown>, value: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_filter_menu_named = (params) => `${params.label}: ${params.value}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_sort_label = () => `Sort`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_sort_newest = () => `Newest`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_sort_oldest = () => `Oldest`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_sort_title = () => `Title A–Z`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_sort_longest = () => `Longest`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_sort_largest = () => `Largest`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_view_label = () => `View`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_view_grid = () => `Grid`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_view_list = () => `List`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_filters_button = () => `Filters`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_filters_button_count = (params) => `Filters · ${params.count}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_filters_title = () => `Filter media`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_clear_filters = () => `Clear filters`


/**
 * @param {{ title: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_actions_named = (params) => `Actions for ${params.title}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_action_edit = () => `Edit details`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_action_delete = () => `Delete`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_col_media = () => `Media`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_col_status = () => `Status`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_col_used = () => `Used in`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_col_duration = () => `Duration`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_col_size = () => `Size`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_col_added = () => `Added`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_col_actions = () => `Actions`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_library_new_title = () => `Upload your first video or audio`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_library_new_body = () => `We prepare it for streaming on every device. Then attach it to content, a portal, or your intro film.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_library_new_hint = () => `Upload or drop files anywhere on this page`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_library_none_title = () => `Nothing matches`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_library_none_body = () => `No media matches this search and these filters.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_library_none_attention_title = () => `Nothing needs attention`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_library_none_attention_body = () => `No failed or stopped items.`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_library_in_library = (params) => `${params.count} items in your library.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_library_error_title = () => `We couldn't load your media`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_library_error_body = () => `Your files are safe. This is a connection problem on our side or yours.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_library_retry = () => `Try again`


/**
 * @param {{ left: NonNullable<unknown>, total: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_library_show_more = (params) => `Show more · ${params.left} of ${params.total} left`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_library_show_more_failed = () => `Couldn't load more. Try again.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_library_error_refused = () => `This search or filter couldn't be loaded. Clear them, then try again.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_library_stale = () => `Couldn't refresh your library. What you see may be out of date.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_library_retry_failed = () => `Still couldn't load. Try again in a moment.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_summary_failed = () => `Couldn't check for items that need attention.`


/**
 * @param {{ title: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_preview_play = (params) => `Play ${params.title}`


/**
 * @param {{ title: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_preview_label = (params) => `${params.title} preview`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_preview_failed = () => `This preview couldn't play.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_preview_not_ready = () => `This isn't ready to play yet.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_preview_expired = () => `The preview link expired. Play it again.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_fact_resolution = () => `Resolution`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_fact_variants = () => `Variants`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_fact_loudness = () => `Loudness`


/**
 * @param {{ value: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_fact_lufs = (params) => `${params.value} LUFS`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_drawer_loading = () => `Loading media`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_drawer_failed_title = () => `Couldn't open this media`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_drawer_gone = () => `It was deleted, or it isn't yours to open.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_drawer_saving = () => `Saving…`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_drawer_saved = () => `Saved`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_drawer_uses_heading = () => `Where it's used`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_drawer_unused = () => `Not used anywhere yet`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_drawer_used_one = () => `Used in 1 place`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_drawer_used = (params) => `Used in ${params.count} places`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_drawer_usage_failed = () => `Couldn't load where it's used.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_select_all = () => `Select all shown`


/**
 * @param {{ title: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_select_row = (params) => `Select ${params.title}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_bulk_label = () => `Selected media`


/**
 * @param {{ count: NonNullable<unknown>, size: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_bulk_selected = (params) => `${params.count} selected · ${params.size}`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_bulk_retry = (params) => `Retry failed (${params.count})`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_bulk_delete = (params) => `Delete ${params.count}`


/**
 * @param {{ max: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_bulk_cap = (params) => `Delete up to ${params.max} at a time.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_bulk_clear = () => `Clear selection`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_bulk_confirm_title = (params) => `Delete ${params.count} items?`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_bulk_confirm_body = () => `Anything a published piece uses stays. Drafts using the others lose their media. Support can restore an item for 30 days.`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_bulk_deleted = (params) => `Deleted ${params.count}.`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_bulk_blocked = (params) => `${params.count} stayed: something published uses them.`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_bulk_failed = (params) => `${params.count} couldn't be deleted. Try again.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_preview_unsupported = () => `This browser can't play this format. Try another browser.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_drawer_signed_out = () => `Your session ended. Sign in again to open this media.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_drawer_busy = () => `Too many in a row. Wait a minute, then try again.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_drawer_title_required = () => `A title is required, so the saved one is back.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_drawer_save_failed_title = () => `Couldn't save the title. Leave the box to try again.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_drawer_save_failed_description = () => `Couldn't save the description. Leave the box to try again.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_drawer_save_failed_both = () => `Couldn't save the title or the description. Leave each box to try again.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_drawer_save_gone = () => `This media was deleted, so the change can't be saved.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_drawer_save_busy = () => `Too many saves in a row. Wait a minute, then leave the box again.`


/**
 * @param {{ title: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_drawer_save_failed_named = (params) => `Couldn't save your change to ${params.title}.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_bulk_nothing = () => `Nothing left to delete: the selection changed.`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_bulk_drafts = (params) => `${params.count} drafts lost their media.`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_bulk_changed = (params) => `${params.count} changed while deleting: check them and try again.`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const media_bulk_rate_limited = (params) => `Too many deletes in a row. Wait a minute, then delete the ${params.count} left.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_form_section_body_desc = () => `Write or paste your content body.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_form_section_publishing = () => `Publishing`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_form_visibility_public_desc = () => `Anyone can view this content`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_form_visibility_private_desc = () => `Only you can see this content`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_form_visibility_members_only_desc = () => `Only organisation members can access`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_form_visibility_purchased_only_desc = () => `Viewers must purchase access`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_form_access_label = () => `Access`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_form_access_free = () => `Free`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_form_access_paid = () => `One-time purchase`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_form_access_subscribers = () => `Subscribers`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_form_access_followers = () => `Followers`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_form_access_team = () => `Team only`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_form_access_payouts_hint = () => `Set up payouts before you can sell content or gate it behind a subscription.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_form_access_payouts_link = () => `Set up payouts`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_form_access_free_short = () => `Anyone`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_form_access_paid_row = () => `Buy once`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_form_access_paid_short = () => `One price`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_form_access_subscribers_short = () => `Your tiers`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_form_access_followers_short = () => `Free to follow`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_form_access_team_short = () => `Your team`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_form_access_members = () => `Members only`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_form_access_members_desc = () => `Only your organisation team members can access`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_form_access_also_purchasable = () => `Also available for one-time purchase`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_form_access_tiers_label = () => `Tiers that include this`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_form_access_tiers_optional_label = () => `Also included in tiers (optional)`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const plan_picker_and_above = () => `and above`


/**
 * @param {{ tierName: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const plan_picker_and_above_aria = (params) => `${params.tierName} and above: tick ${params.tierName} and every dearer tier`


/**
 * @param {{ count: NonNullable<unknown>, total: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const plan_picker_count_film = (params) => `${params.count} of ${params.total} tiers include this film.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const plan_picker_shortcut_hint = () => `"and above" ticks that tier and every dearer one.`


/**
 * @param {{ count: NonNullable<unknown>, total: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const plan_picker_count_paid = (params) => `${params.count} of ${params.total} tiers include it: their subscribers watch without buying.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const plan_picker_none_paid = () => `Not included in any tier: only buyers can watch it.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const plan_picker_closed_title = () => `Closed to subscribers.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const plan_picker_closed_body = () => `No tier is ticked, so only people who bought this film and your team can watch it. Tick a tier to open it to subscribers.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const plan_picker_load_failed = () => `We couldn't load your tiers, so this film's tiers can't be changed right now. Saving keeps them as they are.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const plan_picker_retry = () => `Retry`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const plan_picker_hidden_one = () => `Also in 1 hidden tier, kept for its existing subscribers.`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const plan_picker_hidden_other = (params) => `Also in ${params.count} hidden tiers, kept for their existing subscribers.`


/**
 * @param {{ dearer: NonNullable<unknown>, cheaper: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const plan_gap_film = (params) => `${params.dearer} doesn't include this film, but ${params.cheaper} does.`


/**
 * @param {{ dearer: NonNullable<unknown>, cheaper: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const plan_gap_film_many = (params) => `${params.dearer} doesn't include this film, but ${params.cheaper} do.`


/**
 * @param {{ dearer: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const plan_gap_film_body = (params) => `${params.dearer} costs more, so a ${params.dearer} subscriber would need to change tier to watch it.`


/**
 * @param {{ dearer: NonNullable<unknown>, cheaper: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const plan_gap_course = (params) => `${params.dearer} doesn't include this course, but ${params.cheaper} does.`


/**
 * @param {{ dearer: NonNullable<unknown>, cheaper: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const plan_gap_course_many = (params) => `${params.dearer} doesn't include this course, but ${params.cheaper} do.`


/**
 * @param {{ dearer: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const plan_gap_course_body = (params) => `${params.dearer} costs more, so a ${params.dearer} subscriber would need to change tier to get it.`


/**
 * @param {{ tierName: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const plan_gap_tick = (params) => `Tick ${params.tierName}`


/**
 * @param {{ dearer: NonNullable<unknown>, cheaper: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const plan_gap_tier_row_one = (params) => `${params.dearer} doesn't include 1 item ${params.cheaper} has.`


/**
 * @param {{ dearer: NonNullable<unknown>, count: NonNullable<unknown>, cheaper: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const plan_gap_tier_row_other = (params) => `${params.dearer} doesn't include ${params.count} items ${params.cheaper} has.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const plan_gap_review = () => `Review`


/**
 * @param {{ dearer: NonNullable<unknown>, cheaper: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const plan_gap_tier_list_one = (params) => `${params.dearer} doesn't include 1 item ${params.cheaper} has:`


/**
 * @param {{ dearer: NonNullable<unknown>, count: NonNullable<unknown>, cheaper: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const plan_gap_tier_list_other = (params) => `${params.dearer} doesn't include ${params.count} items ${params.cheaper} has:`


/**
 * @param {{ dearer: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const plan_gap_tier_list_body_one = (params) => `${params.dearer} costs more, so ${params.dearer} subscribers would need to change tier to watch it.`


/**
 * @param {{ dearer: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const plan_gap_tier_list_body_other = (params) => `${params.dearer} costs more, so ${params.dearer} subscribers would need to change tier to watch them.`


/**
 * @param {{ names: NonNullable<unknown>, count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const plan_gap_names_more = (params) => `${params.names} and ${params.count} more`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const plan_gap_tick_it = () => `Tick it`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const plan_gap_tick_both = () => `Tick both`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const plan_gap_tick_all = (params) => `Tick all ${params.count}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const plan_gap_show_it = () => `Show it`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const plan_gap_show_them = () => `Show them`


/**
 * @param {{ name: NonNullable<unknown>, items: NonNullable<unknown>, cheaper: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const plan_gap_create_one = (params) => `${params.name} won't include the ${params.items} ${params.cheaper} has, though it costs more.`


/**
 * @param {{ name: NonNullable<unknown>, items: NonNullable<unknown>, cheaper: NonNullable<unknown>, count2: NonNullable<unknown>, cheaper2: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const plan_gap_create_two = (params) => `${params.name} won't include the ${params.items} ${params.cheaper} has, or the ${params.count2} ${params.cheaper2} has, though it costs more than both.`


/**
 * @param {{ name: NonNullable<unknown>, items: NonNullable<unknown>, cheaper: NonNullable<unknown>, others: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const plan_gap_create_many = (params) => `${params.name} won't include the ${params.items} ${params.cheaper} has, or what ${params.others} have, though it costs more than all of them.`


/**
 * @param {{ tierName: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const plan_gap_create_action = (params) => `Include everything from ${params.tierName}`


/**
 * @param {{ dearer: NonNullable<unknown>, cheaper: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const plan_gap_delete_one = (params) => `${params.dearer} won't include this one, though ${params.cheaper} will.`


/**
 * @param {{ dearer: NonNullable<unknown>, count: NonNullable<unknown>, cheaper: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const plan_gap_delete_other = (params) => `${params.dearer} won't include these ${params.count}, though ${params.cheaper} will.`


/**
 * @param {{ dearer: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const plan_gap_delete_body = (params) => `${params.dearer} costs more.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const plan_count_films_one = () => `1 film`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const plan_count_films_other = (params) => `${params.count} films`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const plan_count_courses_one = () => `1 course`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const plan_count_courses_other = (params) => `${params.count} courses`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const plan_count_items_one = () => `1 item`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const plan_count_items_other = (params) => `${params.count} items`


/**
 * @param {{ films: NonNullable<unknown>, courses: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const plan_counts_films_and_courses = (params) => `${params.films} and ${params.courses}`


/**
 * @param {{ films: NonNullable<unknown>, courses: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const plan_counts_films_dot_courses = (params) => `${params.films} · ${params.courses}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const plan_item_kind_film = () => `Film`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const plan_item_kind_course = () => `Course`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_form_slug_preview = () => `URL preview`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_draft_title_needed = () => `Give it a title to save it.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_draft_save_failed = () => `Couldn’t save your changes.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_draft_confirm_leave = () => `Your latest changes couldn’t be saved. Leave anyway?`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_draft_confirm_leave_untitled = () => `It needs a title before it can be saved. Leave anyway?`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_draft_confirm_leave_live = () => `Leave without updating? Your changes will be lost.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_draft_confirm_leave_slow = () => `Your changes haven’t finished saving. Leave anyway?`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_draft_signed_out = () => `You’ve been signed out. Sign in again in another tab, then try again. Your changes are still here.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_draft_closed_unsaved = () => `Your last changes weren’t saved when the editor closed.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_editor_back = () => `Content`


/**
 * @param {{ type: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_editor_page_title_new = (params) => `New ${params.type}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_editor_type_video = () => `video`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_editor_type_audio = () => `audio`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_editor_type_article = () => `article`


/**
 * @param {{ type: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_editor_not_saved_yet = (params) => `New ${params.type} · not saved yet`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_editor_saving = () => `Saving…`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_editor_saved_just_now = () => `Saved just now`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_editor_saved = () => `Saved`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_editor_steps = () => `Steps`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_editor_step_write = () => `Write`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_editor_step_publish = () => `Publish`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_editor_next = () => `Next: publish`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_editor_next_phone = () => `Next: publish settings`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_editor_next_needs_draft = () => `Add a title, the media or some words first.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_editor_title_label = () => `Title`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_editor_title_placeholder = () => `Give it a title`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_editor_lede_label = () => `Description`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_editor_lede_placeholder = () => `Say what it is in a sentence or two…`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_editor_meta_label = () => `How it’s listed`


/**
 * @param {{ name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_editor_meta_by = (params) => `by ${params.name}`


/**
 * @param {{ minutes: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_editor_meta_read = (params) => `${params.minutes} min read`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_editor_meta_auto = () => `filled in for you`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_editor_price_held_lead = () => `Price and access`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_editor_price_held_rest = () => `go here on the page. You’ll choose them in the next step.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_editor_optional = () => `optional`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_editor_add_notes = () => `Add notes or a transcript`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_editor_body_label = () => `Article`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_editor_notes_label = () => `Notes or a transcript`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_editor_body_placeholder = () => `Keep writing…`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_editor_notes_placeholder = () => `Keep writing, or paste a transcript…`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_editor_media_add_video = () => `Add the video`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_editor_media_add_audio = () => `Add the audio`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_editor_media_hint = () => `Drop a file here, or choose one you’ve already uploaded`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_editor_media_choose = () => `Choose from library`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_editor_media_upload = () => `Upload`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_editor_media_drop = () => `Drop it to upload`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_editor_media_choose_another = () => `Choose another`


/**
 * @param {{ name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_editor_media_uploading = (params) => `Uploading ${params.name} · keep writing`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_editor_media_preparing_video = () => `Preparing your video for streaming · keep writing`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_editor_media_preparing_audio = () => `Preparing your audio · keep writing`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_editor_media_loading = () => `Loading the media`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_editor_cover_add_article = () => `Add a cover image`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_editor_cover_hint_article = () => `optional · how it looks in lists`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_editor_cover_add_audio = () => `Add a cover`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_editor_cover_hint_audio = () => `listeners see the waveform until you add one`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_editor_cover_needs_draft = () => `Add a title first`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_editor_cover_alt = () => `The cover`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_editor_cover_change = () => `Change cover`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_editor_cover_remove = () => `Remove cover`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_editor_cover_uploading = () => `Uploading the cover…`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_editor_cover_type = () => `A cover must be a PNG, JPEG or WebP image.`


/**
 * @param {{ size: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_editor_cover_too_big = (params) => `A cover must be under ${params.size} MB.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_editor_cover_failed = () => `Couldn’t upload the cover. Try again.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_editor_cover_remove_failed = () => `Couldn’t remove the cover. Try again.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_editor_next_needs_cover = () => `Wait for the cover to finish`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_editor_next_needs_upload = () => `Wait for the upload to start`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_editor_failed = () => `Something went wrong in the editor. Reload the page to carry on: what was saved is kept.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_editor_publish_failed = () => `Couldn’t publish it. Try again.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_editor_back_to_writing = () => `Back to writing`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_editor_step_done = () => `done`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_editor_cover_add_video = () => `Upload an image`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_editor_cover_hint_video = () => `people see the video’s poster until you choose one`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_editor_cover_use_poster = () => `Use the video’s poster`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_form_slug_shape = () => `Use lowercase letters and numbers, with a single hyphen between words.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_publish_intro = () => `Choose who can watch it and where it shows up. Changes save as you go.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_publish_who = () => `Who can watch`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_publish_card = () => `How it looks in lists`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_publish_card_hint = () => `This is the card people see on your homepage, in search and in their library.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_publish_where = () => `Where it appears`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_publish_optional = () => `optional`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_publish_where_no_categories = () => `No categories`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_publish_where_featured = () => `on the homepage`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_publish_where_not_featured = () => `not on the homepage`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_publish_gaps = () => `Before this can go live`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_publish_gaps_none = () => `Nothing is missing. It’s ready to go live.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_publish_gap_title = () => `Give it a title.`


/**
 * @param {{ type: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_publish_gap_media = (params) => `Add the ${params.type}.`


/**
 * @param {{ type: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_publish_gap_uploading = (params) => `The ${params.type} is still uploading. You can publish it once it’s ready.`


/**
 * @param {{ type: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_publish_gap_preparing = (params) => `The ${params.type} is still being prepared. You can publish it once it’s ready.`


/**
 * @param {{ type: NonNullable<unknown>, pct: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_publish_gap_preparing_pct = (params) => `The ${params.type} is still being prepared (${params.pct}%). You can publish it once it’s ready.`


/**
 * @param {{ type: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_publish_gap_media_failed = (params) => `The ${params.type} couldn’t be prepared. Choose another, or try it again.`


/**
 * @param {{ type: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_publish_gap_media_deleted = (params) => `The ${params.type} was deleted. Choose another.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_publish_gap_body = () => `Write something for people to read.`


/**
 * @param {{ price: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_publish_gap_price = (params) => `Set a price of at least ${params.price}.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_publish_gap_tier = () => `Choose at least one plan that includes it.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_publish_gap_payouts = () => `Set up payouts to sell it or include it in a plan.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_publish_gap_cover_deleted = () => `The cover is a frame of a video that was deleted. Choose another image.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_publish_gap_team = () => `You’re no longer on this organisation’s team, so you can’t publish here.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_publish_gap_fix_on_write = () => `Go to writing`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_publish_button = () => `Publish`


/**
 * @param {{ price: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_publish_button_price = (params) => `Publish for ${params.price}`


/**
 * @param {{ title: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_publish_live = (params) => `“${params.title}” is live.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_publish_gaps_when_ready = () => `Everything else is set.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_publish_button_when_ready = () => `Publish when ready`


/**
 * @param {{ price: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_publish_button_when_ready_price = (params) => `Publish when ready · ${params.price}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_publish_scheduling = () => `Scheduling it…`


/**
 * @param {{ type: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_publish_gap_preparing_when_ready = (params) => `The ${params.type} is still being prepared. Publish when ready, and it goes live by itself the moment it’s ready.`


/**
 * @param {{ type: NonNullable<unknown>, pct: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_publish_gap_preparing_pct_when_ready = (params) => `The ${params.type} is still being prepared (${params.pct}%). Publish when ready, and it goes live by itself the moment it’s ready.`


/**
 * @param {{ type: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_publish_gap_uploading_when_ready = (params) => `The ${params.type} is still uploading. Publish when ready, and it goes live by itself the moment it’s ready.`


/**
 * @param {{ type: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_publish_gap_upload_stopped = (params) => `The ${params.type}’s upload stopped. Choose another, or upload it again.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_publish_scheduled_heading = () => `Goes live when ready`


/**
 * @param {{ type: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_publish_scheduled_body = (params) => `Scheduled. It goes live by itself as soon as the ${params.type} is ready. Price, payouts and the link are already checked. Edits you make before then go live with it.`


/**
 * @param {{ type: NonNullable<unknown>, pct: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_publish_scheduled_body_pct = (params) => `Scheduled. It goes live by itself as soon as the ${params.type} is ready (${params.pct}% now). Price, payouts and the link are already checked. Edits you make before then go live with it.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_publish_scheduled_cancel = () => `Cancel`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_publish_scheduled_cancel_label = () => `Cancel publish when ready`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_publish_scheduled_cancelled = () => `Cancelled. It’s an ordinary draft again.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_publish_scheduled_ended = () => `No longer scheduled. It’s an ordinary draft again.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_publish_scheduled_cancel_failed = () => `That didn’t cancel. Try again.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_publish_scheduled_close = () => `You can close this. We’ll email you when it’s live.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_publish_scheduled_keep_open = () => `Keep this tab open until the upload finishes. After that, you can close it.`


/**
 * @param {{ title: NonNullable<unknown>, type: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_publish_scheduled_toast = (params) => `${params.title} is scheduled. It goes live by itself when the ${params.type} is ready.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_publish_scheduled_still_waiting = () => `Not live yet. Check again in a moment.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_publish_scheduled_cancel_refused = () => `That didn’t cancel. Reload the page to see where it stands.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_publish_done = () => `Done`


/**
 * @param {{ type: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_publish_scheduled_settling = (params) => `The ${params.type} is ready, so it should be live in a moment.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_publish_scheduled_check_again = () => `Check again`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_publish_scheduled_unread = () => `We couldn’t check just now. Try again in a moment.`


/**
 * @param {{ type: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_publish_scheduled_ready = (params) => `The ${params.type} is ready.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_publish_live_unread = () => `We couldn’t load its link just now. Check again, or find it in your content list.`


/**
 * @param {{ type: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_publish_scheduled_media_failed = (params) => `The ${params.type} couldn’t be prepared, so it isn’t live yet. Try again, and the schedule carries on, or choose another ${params.type}.`


/**
 * @param {{ type: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_publish_scheduled_choose_media = (params) => `Choose another ${params.type}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_publish_view = () => `View`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_publish_blocked = () => `It didn’t go live, so it’s still a draft. Nothing was lost.`


/**
 * @param {{ type: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_publish_blocked_media_failed = (params) => `The ${params.type} couldn’t be processed. Choose another.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_publish_blocked_other = () => `Something changed after you asked. Check the settings below, then publish again.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_live_badge = () => `Live`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_live_badge_unpublished = () => `Off sale`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_live_tabs_label = () => `What to edit`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_live_tab_page = () => `Page`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_live_tab_settings = () => `Settings`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_live_no_changes = () => `Nothing to update`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_live_changes_one = () => `1 change not live yet`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_live_changes = (params) => `${params.count} changes not live yet`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_live_updating = () => `Updating…`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_live_discard = () => `Discard`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_live_update = () => `Update`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_live_updated = () => `Your changes are live.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_live_updated_unpublished = () => `Updated. People who bought it see the changes; it stays off sale.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_live_link_label = () => `Link`


/**
 * @param {{ slug: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_live_link_path = (params) => `…/content/${params.slug}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_live_link_stays = () => `stays the same when you rename it`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_live_link_change = () => `Change`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_live_link_warning = () => `Links people already have stop working when this changes. Old links aren’t sent on to the new one.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_live_price_held_rest = () => `go here on the page. You change them on Settings.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_live_media_hint = () => `A live piece takes media that’s ready to play: choose it from your library.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_live_media_dropped = () => `Upload it to your media library first. Once it’s ready to play, choose it here.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_live_cover_not_taken = () => `The new cover couldn’t be used, so the old one stays. Choose it again.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_live_leaving_held = () => `Leaving once it’s sent…`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_live_leave_now = () => `Leave now`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_live_connect_unread = () => `Couldn’t check your payout setup. Update checks it again.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_live_connect_unread_again = () => `Still couldn’t check your payout setup. Update checks it again.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_live_connect_checked = () => `Payout setup checked.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_live_portal_in = () => `Also in the portal`


/**
 * @param {{ number: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_live_portal_stage = (params) => `stage ${params.number}`


/**
 * @param {{ numbers: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_live_portal_stages = (params) => `stages ${params.numbers}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_live_portal_change = () => `Change that in the portal.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_live_portals_unread = () => `Couldn’t check which portals it’s in.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_live_shader = () => `Full-screen background`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_live_shader_hint = () => `What plays behind it when a listener opens it full screen.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_live_off = () => `Unpublish or delete`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_live_unpublish_hint = () => `Unpublishing takes it off sale and off your pages. People who bought it keep it.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_live_republish_hint = () => `It’s off sale. People who bought it still have it.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_live_republish = () => `Publish again`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_live_delete_hint = () => `Deleting it can’t be undone.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_live_delete = () => `Delete`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_live_leave_title = () => `Update before you go?`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_live_leave_body_one = () => `1 change isn’t live yet.`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_live_leave_body = (params) => `${params.count} changes aren’t live yet.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_live_leave_stay = () => `Stay`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_live_leave_discard = () => `Discard changes`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_editor_leave_title = () => `Leave the editor?`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_editor_leave_anyway = () => `Leave anyway`


/**
 * @param {{ type: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_publish_media_unread = (params) => `Couldn’t check the ${params.type}. Publishing checks it again.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_publish_connect_unread = () => `Couldn’t check your payout setup. Publishing checks it again.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_publish_connect_unread_again = () => `Still couldn’t check your payout setup. Publishing checks it again.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_publish_connect_retrying = () => `Checking your payout setup again…`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_publish_connect_checking = () => `Checking your payout setup…`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_publish_where_categories_unread = () => `Couldn’t load categories`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_publish_gap_slug = () => `Fix the slug: use lowercase letters and numbers, with a single hyphen between words.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_publish_gap_fix_here = () => `Fix it`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_drafts_step_write = () => `Step 1 of 2`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_drafts_step_publish_one = () => `Step 2 of 2 · 1 thing left`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_drafts_step_publish = (params) => `Step 2 of 2 · ${params.count} things left`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_drafts_ready = () => `Ready to publish`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_drafts_payouts_unread = () => `Couldn’t check your payout setup. Open it to check again.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_drafts_payouts_checking = () => `Checking your payout setup…`


/**
 * @param {{ when: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_drafts_edited = (params) => `edited ${params.when}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_new_menu = () => `New`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_new_menu_drafts = () => `Continue a draft`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_new_menu_start = () => `Start something new`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_new_menu_video_hint = () => `a film or lesson`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_new_menu_audio_hint = () => `a podcast or track`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_new_menu_article_hint = () => `written, no media`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_new_menu_all_drafts = (params) => `All drafts (${params.count})`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_new_menu_drafts_loading = () => `Finding your drafts…`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_new_menu_drafts_failed = () => `Couldn’t load your drafts.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_new_menu_drafts_failed_again = () => `Still couldn’t load your drafts.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_new_menu_drafts_retrying = () => `Trying again…`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_filter_label = () => `Filter by status`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_filter_all = () => `All`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_where_label = () => `Where`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_where_all = () => `Everywhere`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_where_personal = () => `Personal`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_category_label = () => `Category`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_category_any = () => `Any`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_category_this = () => `This category`


/**
 * @param {{ name: NonNullable<unknown>, count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_categories_more = (params) => `${params.name} +${params.count}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_categories_unread = () => `Couldn’t load the categories.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_categories_unread_again = () => `Still couldn’t load the categories.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_needs_label = () => `Needs you`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_needs_live_media_gone_one = () => `1 live piece’s media is gone`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_needs_live_media_gone = (params) => `${params.count} live pieces’ media is gone`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_needs_scheduled_one = () => `1 goes live when ready`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_needs_scheduled = (params) => `${params.count} go live when ready`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_needs_didnt_go_live_one = () => `1 didn’t go live`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_needs_didnt_go_live = (params) => `${params.count} didn’t go live`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_needs_media_gone_one = () => `1 draft needs new media`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_needs_media_gone = (params) => `${params.count} drafts need new media`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_needs_processing_one = () => `1 waiting on processing`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_needs_processing = (params) => `${params.count} waiting on processing`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_needs_ready_one = () => `1 draft ready to publish`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_needs_ready = (params) => `${params.count} drafts ready to publish`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_needs_live_media_gone_named = () => `Live pieces whose media is gone`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_needs_scheduled_named = () => `Going live when ready`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_needs_didnt_go_live_named = () => `Didn’t go live`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_needs_media_gone_named = () => `Drafts that need new media`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_needs_processing_named = () => `Waiting on processing`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_needs_ready_named = () => `Drafts ready to publish`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_needs_unread = () => `Couldn’t check what needs you.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_needs_unread_again = () => `Still couldn’t check what needs you.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_list_facet_retrying = () => `Trying again…`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_filter_draft = () => `Drafts`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_filter_published = () => `Published`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_filter_off_sale = () => `Off sale`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_load_failed = () => `We couldn't load your content. Nothing has changed.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_load_failed_again = () => `We still couldn't load your content.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_load_retry_ok = () => `Your content loaded.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_list_command_bar_label = () => `Content actions`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_list_count = (params) => `${params.count} items`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_list_count_one = () => `1 item`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_list_count_narrowed = (params) => `${params.count} matching`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_list_search_label = () => `Search content`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_list_access_paid = () => `Paid`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_list_access_course = () => `Portal only`


/**
 * @param {{ price: NonNullable<unknown>, tiers: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_list_access_price_or_tier = (params) => `${params.price} or ${params.tiers}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_list_access_purchase_and_tier = () => `Purchase + tier`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_list_access_buyers_keep = () => `Buyers keep access`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_list_access_no_tier = () => `In no tier yet`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_list_sort_updated = () => `Last updated`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_list_sort_published = () => `Recently published`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_list_sort_views = () => `Most viewed`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_list_sort_sales = () => `Best selling`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_list_filters_title = () => `Filter content`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_list_caption = () => `Your content`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_list_col_content = () => `Content`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_list_col_status = () => `Status`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_list_col_views = () => `Views`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_list_col_sales = () => `Sales`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_list_col_updated = () => `Updated`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_list_none = () => `None`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_list_views_count = (params) => `${params.count} views`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_list_sales_count = (params) => `${params.count} sales`


/**
 * @param {{ pct: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_list_scheduled_pct = (params) => `Goes live when ready · ${params.pct}%`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_list_loading = () => `Loading your content`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_list_no_match = () => `Nothing matches these filters.`


/**
 * @param {{ filters: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_list_no_match_named = (params) => `Nothing matches ${params.filters}.`


/**
 * @param {{ title: NonNullable<unknown>, value: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_list_filter_named = (params) => `${params.title}: ${params.value}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_list_search_facet = () => `Search`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_publish_gaps_left = (params) => `${params.count} left to do before it can go live.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_publish_wait_category = () => `Wait for the new category to be added`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_publish_saved_press_again = () => `Your changes are saved. Press Publish to put it live.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_publish_publishing = () => `Publishing…`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_publish_publishing_then_move = () => `Publishing. You’ll go on once it’s done.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_publish_opening_content = () => `Opening your content…`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_publish_going_on = () => `Going on…`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_editor_publish_save_slow = () => `Still saving your changes. Try Publish again in a moment.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_form_slug_check_failed = () => `Couldn’t check whether this slug is free.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_form_categories_failed = () => `Couldn’t load the categories.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_editor_reload = () => `Reload the page`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_editor_not_found = () => `This piece was deleted, or isn’t yours to edit.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_editor_unknown_type = () => `This piece can’t be opened in the editor.`


/**
 * @param {{ title: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_editor_went_live_elsewhere = (params) => `“${params.title}” went live while you were writing. Your latest changes aren’t on it yet.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_editor_open_live = () => `Open it to update`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_live_carried = () => `Your changes from writing are here. Update puts them live.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_live_carried_off_sale = () => `Your changes from writing are here. Update saves them; it stays off sale.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_live_carried_lost = () => `Your changes from writing couldn’t be brought over. This is the piece as it is live.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_editor_open_live_failed = () => `It couldn’t be opened just now. Your changes are still here, so try again.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_editor_open_live_save_slow = () => `Your last change is still saving. Try again in a moment.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_preview_button = () => `Preview as a visitor`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_preview_region = () => `Preview`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_preview_draft = () => `Preview · not live yet`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_preview_live = () => `Preview · this is live`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_preview_back = () => `Back to editing`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_preview_title_suffix = () => `Preview`


/**
 * @param {{ type: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_preview_media_none = (params) => `There’s no ${params.type} yet. Add it while writing, and it plays here.`


/**
 * @param {{ type: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_preview_media_preparing = (params) => `The ${params.type} is still being prepared. It plays here once it’s ready.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_editor_read_failed = () => `Couldn’t load this piece.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_editor_signed_out = () => `Your session ended. Sign in again to carry on.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const seo_default_site_name = () => `Revelations`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const seo_default_description = () => `Discover transformative content from independent creators`


/**
 * @param {{ username: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const creator_content_title = (params) => `${params.username}'s Content`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const creator_content_search_placeholder = () => `Search content...`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const creator_content_filter_all = () => `All`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const creator_content_filter_video = () => `Video`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const creator_content_filter_audio = () => `Audio`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const creator_content_filter_article = () => `Article`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const creator_content_empty = () => `No content available`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const creator_content_empty_description = () => `This creator hasn't published any content yet.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const creator_content_no_results = () => `No content matches your search`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const creator_content_error_title = () => `Content Error`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const creator_content_error_description = () => `Something went wrong loading content. Please try again.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const library_sort_label = () => `Sort by`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const library_sort_recent_purchase = () => `Recently Purchased`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const library_sort_recent_watched = () => `Recently Watched`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const library_sort_az = () => `A-Z`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const library_sort_za = () => `Z-A`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_customers_title = () => `Customers`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_customers_empty = () => `No customers yet. Customers will appear here once they make a purchase.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_customers_empty_description = () => `Customers will appear here once they make a purchase.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_customers_col_name = () => `Name`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_customers_col_email = () => `Email`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_customers_col_purchases = () => `Purchases`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_customers_col_spent = () => `Total Spent`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_customers_col_joined = () => `Joined`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_customers_error_title = () => `Customers Error`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_customers_error_description = () => `Something went wrong loading customers. Please try again.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_customers_error_back_to_studio = () => `Back to Studio`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_customers_drawer_title = () => `Customer Details`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_customers_drawer_profile = () => `Profile`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_customers_drawer_email = () => `Email`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_customers_drawer_joined = () => `Joined`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_customers_drawer_stats = () => `Statistics`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_customers_drawer_total_spent = () => `Total Spent`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_customers_drawer_purchases = () => `Purchases`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_customers_drawer_purchase_history = () => `Purchase History`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_customers_drawer_col_date = () => `Date`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_customers_drawer_col_content = () => `Content`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_customers_drawer_col_amount = () => `Amount`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_customers_drawer_no_purchases = () => `No purchase history available.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_customers_drawer_grant_access = () => `Grant Access`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_customers_drawer_loading = () => `Loading customer details...`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_customers_drawer_error = () => `Failed to load customer details.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_customers_grant_title = () => `Grant Content Access`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_customers_grant_description = () => `Grant complimentary access to content for this customer.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_customers_grant_select_content = () => `Select Content`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_customers_grant_select_placeholder = () => `Choose content to grant access...`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_customers_grant_confirm = () => `Grant Access`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_customers_grant_success = () => `Access granted successfully.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_customers_grant_error = () => `Failed to grant access.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_customers_grant_none = () => `Nothing here can be granted. A grant only opens paid or subscriber content.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_customers_grant_load_error = () => `Couldn't load the content you can grant. Close this and try again.`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_customers_grant_capped = (params) => `Showing the first ${params.count} items.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_customers_grants_heading = () => `Access grants`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_customers_grants_loading = () => `Loading access grants`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_customers_grants_empty = () => `No access granted. Use Grant Access to give this customer an item for free.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_customers_grants_load_error = () => `Couldn't load this customer's access grants.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_customers_grants_retry = () => `Try again`


/**
 * @param {{ date: NonNullable<unknown>, name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_customers_grants_granted_by = (params) => `Granted ${params.date} by ${params.name}`


/**
 * @param {{ date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_customers_grants_granted = (params) => `Granted ${params.date}`


/**
 * @param {{ date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_customers_grants_revoked = (params) => `Revoked ${params.date}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_customers_grants_revoke = () => `Revoke`


/**
 * @param {{ title: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_customers_grants_revoke_label = (params) => `Revoke access to ${params.title}`


/**
 * @param {{ title: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_customers_grants_revoke_title = (params) => `Revoke access to ${params.title}?`


/**
 * @param {{ name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_customers_grants_revoke_description = (params) => `${params.name} loses access to this item. Anything they are watching stops within 10 minutes. Their purchases are not affected.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_customers_grants_revoke_confirm = () => `Revoke access`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_customers_grants_revoke_error = () => `Couldn't revoke access. Nothing has changed, so try again.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_customers_search_placeholder = () => `Search customers...`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_customers_stat_total_customers = () => `Total Customers`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_customers_stat_page_revenue = () => `Page Revenue`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_customers_stat_page_avg_spend = () => `Avg. Spend`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_customers_copy_email = () => `Copy email`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_customers_copy_email_failed = () => `Failed to copy email`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_customers_filter_joined = () => `Joined`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_customers_filter_joined_all = () => `All dates`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_customers_filter_last_7_days = () => `Last 7 days`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_customers_filter_last_30_days = () => `Last 30 days`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_customers_filter_last_90_days = () => `Last 90 days`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_customers_filter_spend = () => `Spend`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_customers_filter_spend_all = () => `All amounts`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_customers_filter_under_10 = () => `Under £10`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_customers_filter_10_to_50 = () => `£10 – £50`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_customers_filter_50_to_100 = () => `£50 – £100`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_customers_filter_over_100 = () => `Over £100`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_customers_bulk_grant_access = () => `Grant Access`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_customers_bulk_grant_title = (params) => `Grant Access to ${params.count} Customers`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_customers_bulk_grant_description = () => `Grant complimentary access to the selected customers.`


/**
 * @param {{ completed: NonNullable<unknown>, total: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_customers_bulk_grant_progress = (params) => `Granting... ${params.completed} of ${params.total}`


/**
 * @param {{ succeeded: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_customers_bulk_grant_success = (params) => `Access granted to ${params.succeeded} customers.`


/**
 * @param {{ succeeded: NonNullable<unknown>, failed: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_customers_bulk_grant_partial = (params) => `Granted to ${params.succeeded}, failed for ${params.failed}.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_customers_export_csv = () => `Export CSV`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_customers_trend_up = () => `Spending trending up`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_customers_trend_down = () => `Spending trending down`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_customers_page_size = () => `Items per page`


/**
 * @param {{ name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_customers_view_details = (params) => `View ${params.name} details`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_customers_col_actions = () => `Actions`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_customers_action_copy_email = () => `Copy email address`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_customers_action_view_details = () => `View details`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_customers_email_copied = () => `Email copied`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_customers_filter_content = () => `Content`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_customers_filter_content_all = () => `All content`


/**
 * @param {{ filtered: NonNullable<unknown>, loaded: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_customers_filtered_count = (params) => `Showing ${params.filtered} of ${params.loaded} on this page`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const settings_general_title = () => `General Settings`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const settings_platform_name = () => `Platform Name`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const settings_support_email = () => `Support Email`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const settings_contact_url = () => `Contact URL`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const settings_timezone = () => `Timezone`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const settings_social_title = () => `Social Links`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const settings_twitter = () => `Twitter / X`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const settings_youtube = () => `YouTube`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const settings_instagram = () => `Instagram`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const settings_tiktok = () => `TikTok`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const settings_save = () => `Save Changes`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const settings_saved = () => `Settings updated successfully.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const settings_validation_summary = () => `Some changes could not be saved`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const team_title = () => `Team`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const team_invite = () => `Invite Member`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const team_invite_email = () => `Email Address`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const team_invite_role = () => `Role`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const team_invite_send = () => `Send Invite`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const team_role_owner = () => `Owner`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const team_role_admin = () => `Admin`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const team_role_creator = () => `Creator`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const team_role_member = () => `Member`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const team_remove = () => `Remove`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const team_change_role = () => `Change Role`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const team_empty = () => `No team members yet. Invite your first member to get started.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const team_col_name = () => `Name`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const team_col_email = () => `Email`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const team_col_role = () => `Role`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const team_col_joined = () => `Joined`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const team_col_actions = () => `Actions`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const team_error_title = () => `Team Error`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const team_error_description = () => `Something went wrong loading team data. Please try again.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const team_error_back_to_studio = () => `Back to Studio`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const analytics_title = () => `Analytics`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const analytics_revenue_title = () => `Revenue Over Time`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const analytics_top_content = () => `Top Content by Revenue`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const analytics_date_7d = () => `7 days`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const analytics_date_30d = () => `30 days`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const analytics_date_90d = () => `90 days`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const analytics_date_year = () => `Year`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const analytics_cmd_date_range_label = () => `Date range`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const analytics_cmd_custom_range = () => `Custom`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const analytics_cmd_custom_range_heading = () => `Custom date range`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const analytics_cmd_start_date = () => `Start date`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const analytics_cmd_end_date = () => `End date`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const analytics_cmd_apply = () => `Apply`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const analytics_cmd_compare_toggle = () => `Compare to previous period`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const analytics_cmd_compare_custom_link = () => `Customise compare range`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const analytics_cmd_compare_custom_heading = () => `Custom compare range`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const analytics_cmd_compare_from = () => `Compare from`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const analytics_cmd_compare_to = () => `Compare to`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const analytics_cmd_eyebrow = () => `Studio`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const analytics_cmd_window_last_7d = () => `Last 7 days`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const analytics_cmd_window_last_30d = () => `Last 30 days`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const analytics_cmd_window_last_90d = () => `Last 90 days`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const analytics_cmd_window_last_year = () => `Last year`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const analytics_cmd_window_custom = () => `Custom range`


/**
 * @param {{ label: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const analytics_cmd_window_aria = (params) => `Current window: ${params.label}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const analytics_empty = () => `No analytics data available for this period.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const analytics_chart_tab_revenue = () => `Revenue`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const analytics_chart_tab_subscribers = () => `Subscribers`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const analytics_chart_tab_followers = () => `Followers`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const analytics_chart_empty = () => `Not enough data yet for this window.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const analytics_chart_loading_label = () => `Loading chart`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const analytics_chart_compare_label = () => `Previous period`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const analytics_chart_current_label = () => `Current period`


/**
 * @param {{ percent: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const analytics_chart_tooltip_delta_up = (params) => `+${params.percent}% vs previous`


/**
 * @param {{ percent: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const analytics_chart_tooltip_delta_down = (params) => `${params.percent}% vs previous`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const analytics_chart_tooltip_delta_flat = () => `No change vs previous`


/**
 * @param {{ days: NonNullable<unknown>, total: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const analytics_chart_aria_revenue = (params) => `Revenue over ${params.days} days, total ${params.total}`


/**
 * @param {{ days: NonNullable<unknown>, total: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const analytics_chart_aria_subscribers = (params) => `New subscribers over ${params.days} days, total ${params.total}`


/**
 * @param {{ days: NonNullable<unknown>, total: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const analytics_chart_aria_followers = (params) => `New followers over ${params.days} days, total ${params.total}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const analytics_col_rank = () => `#`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const analytics_col_title = () => `Title`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const analytics_col_revenue = () => `Revenue`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const analytics_col_purchases = () => `Purchases`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const analytics_leaderboard_col_rank = () => `#`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const analytics_leaderboard_col_title = () => `Title`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const analytics_leaderboard_col_revenue = () => `Revenue`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const analytics_leaderboard_col_purchases = () => `Purchases`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const analytics_leaderboard_col_views = () => `Views`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const analytics_leaderboard_col_trend = () => `Trend`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const analytics_leaderboard_empty = () => `No content in this period yet.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const analytics_leaderboard_loading_label = () => `Loading leaderboard`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const analytics_leaderboard_no_thumbnail_alt = () => `No thumbnail`


/**
 * @param {{ amount: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const analytics_leaderboard_delta_increase = (params) => `increased by ${params.amount}`


/**
 * @param {{ amount: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const analytics_leaderboard_delta_decrease = (params) => `decreased by ${params.amount}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const analytics_error_title = () => `Analytics Error`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const analytics_error_description = () => `Something went wrong loading analytics. Please try again.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const analytics_error_back_to_studio = () => `Back to Studio`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const analytics_page_description = () => `Measure the pulse of your platform — revenue, audience, and engagement at a glance.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const analytics_kpi_revenue_label = () => `Revenue`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const analytics_kpi_subscribers_label = () => `Active subscribers`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const analytics_kpi_followers_label = () => `Followers`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const analytics_kpi_purchases_label = () => `Purchases`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const analytics_section_kpis_label = () => `Headline metrics`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const analytics_section_chart_label = () => `Trend over time`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const analytics_section_leaderboard_label = () => `Top content`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const analytics_section_leaderboard_heading = () => `Top content by revenue`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const analytics_section_creator_revenue_heading = () => `Revenue by creator`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const analytics_creator_revenue_loading_label = () => `Loading creator revenue split`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const analytics_creator_revenue_empty = () => `No creator holds an agreement or has earned yet.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const analytics_creator_revenue_col_creator = () => `Creator`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const analytics_creator_revenue_col_earned = () => `Earned`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const analytics_creator_revenue_col_subscription_share = () => `Subscription share`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const analytics_creator_revenue_col_sales_share = () => `Sales share`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const analytics_creator_revenue_col_last_payout = () => `Last payout`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const analytics_creator_revenue_col_pending = () => `Pending`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const analytics_creator_revenue_no_payout = () => `No payouts drained yet`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const analytics_creator_revenue_share_none = () => `None`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const analytics_creator_revenue_share_missing = () => `No share recorded`


/**
 * @param {{ share: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const analytics_creator_revenue_inline_subscription = (params) => `Subs ${params.share}`


/**
 * @param {{ share: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const analytics_creator_revenue_inline_sales = (params) => `Sales ${params.share}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const analytics_revenue_kinds_label = () => `Revenue by kind`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const analytics_revenue_kind_one_off = () => `One-off`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const analytics_revenue_kind_course = () => `Courses`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const analytics_revenue_kind_subscription = () => `Subscriptions`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const analytics_revenue_kind_course_plan = () => `Course plans`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const dashboard_revenue_load_failed = () => `We couldn't load your revenue.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const dashboard_revenue_load_failed_again = () => `We still couldn't load your revenue.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const dashboard_revenue_load_retry_ok = () => `Revenue loaded.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const analytics_revenue_load_failed = () => `We couldn't load your revenue.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const analytics_revenue_load_failed_again = () => `We still couldn't load your revenue.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const analytics_revenue_load_retry_ok = () => `Revenue loaded.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const analytics_subscribers_load_failed = () => `We couldn't load your subscribers.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const analytics_subscribers_load_failed_again = () => `We still couldn't load your subscribers.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const analytics_subscribers_load_retry_ok = () => `Subscribers loaded.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const analytics_followers_load_failed = () => `We couldn't load your followers.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const analytics_followers_load_failed_again = () => `We still couldn't load your followers.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const analytics_followers_load_retry_ok = () => `Followers loaded.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const analytics_top_content_load_failed = () => `We couldn't load your top content.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const analytics_top_content_load_failed_again = () => `We still couldn't load your top content.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const analytics_top_content_load_retry_ok = () => `Top content loaded.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const analytics_creator_revenue_load_failed = () => `We couldn't load revenue by creator.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const analytics_creator_revenue_load_failed_again = () => `We still couldn't load revenue by creator.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const analytics_creator_revenue_load_retry_ok = () => `Revenue by creator loaded.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const dashboard_activity_load_failed = () => `We couldn't load your recent activity.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const dashboard_activity_load_failed_again = () => `We still couldn't load your recent activity.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const dashboard_activity_load_retry_ok = () => `Recent activity loaded.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const kpi_loading_label = () => `Loading metric`


/**
 * @param {{ percent: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const kpi_delta_increase = (params) => `increased by ${params.percent} percent`


/**
 * @param {{ percent: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const kpi_delta_decrease = (params) => `decreased by ${params.percent} percent`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const kpi_delta_no_change = () => `no change`


/**
 * @param {{ count: NonNullable<unknown>, min: NonNullable<unknown>, max: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const kpi_sparkline_label = (params) => `Trend over the last ${params.count} data points, ranging from ${params.min} to ${params.max}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const analytics_narrative_aria_label = () => `At-a-glance summary`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const analytics_narrative_loading_label = () => `Loading summary`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const analytics_narrative_no_compare = () => `No comparison window selected yet — turn on compare-to-previous to see trends.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const analytics_narrative_no_data = () => `Still early days — as your audience grows, this is where you'll see your wins.`


/**
 * @param {{ percent: NonNullable<unknown>, amount: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const analytics_narrative_revenue_big_win = (params) => `Revenue climbed ${params.percent}% to ${params.amount} — your strongest stretch yet.`


/**
 * @param {{ percent: NonNullable<unknown>, amount: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const analytics_narrative_revenue_win = (params) => `Revenue rose ${params.percent}% to ${params.amount}, a healthy step up on last period.`


/**
 * @param {{ amount: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const analytics_narrative_revenue_flat = (params) => `Revenue held steady at ${params.amount} — a solid base to build on.`


/**
 * @param {{ percent: NonNullable<unknown>, amount: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const analytics_narrative_revenue_loss = (params) => `Revenue eased off ${params.percent}% to ${params.amount} — a quiet window, but the audience is still there.`


/**
 * @param {{ percent: NonNullable<unknown>, amount: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const analytics_narrative_revenue_big_loss = (params) => `Revenue dipped ${params.percent}% to ${params.amount} — worth a closer look at what shifted.`


/**
 * @param {{ amount: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const analytics_narrative_revenue_first = (params) => `You brought in ${params.amount} this period — a real start to build from.`


/**
 * @param {{ count: NonNullable<unknown>, multiplier: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const analytics_narrative_subscribers_big_win = (params) => `${params.count} new subscribers joined — almost ${params.multiplier}x last period.`


/**
 * @param {{ count: NonNullable<unknown>, percent: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const analytics_narrative_subscribers_win = (params) => `${params.count} new subscribers signed up, up ${params.percent}% on last period.`


/**
 * @param {{ percent: NonNullable<unknown>, count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const analytics_narrative_subscribers_loss = (params) => `New subscribers eased back ${params.percent}% — still ${params.count} joined this window.`


/**
 * @param {{ percent: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const analytics_narrative_followers_win = (params) => `Followers grew ${params.percent}% — early signs of momentum.`


/**
 * @param {{ percent: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const analytics_narrative_followers_loss = (params) => `Follower growth slowed ${params.percent}% — a quieter window for reach.`


/**
 * @param {{ title: NonNullable<unknown>, amount: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const analytics_narrative_top_performer = (params) => `Your top performer was ${params.title}, pulling in ${params.amount}.`


/**
 * @param {{ title: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const analytics_narrative_top_rising = (params) => `${params.title} is on the rise — watch time up meaningfully vs last period.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const analytics_zero_state_heading = () => `Your analytics will appear here.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const analytics_zero_state_description = () => `As customers engage with your content, trends and insights will fill in automatically.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const analytics_zero_state_illustration_alt = () => `Faint flat chart lines suggesting a blank analytics view waiting for data.`


/**
 * @param {{ price: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const checkout_purchase_button = (params) => `Purchase for ${params.price}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const checkout_purchase_button_free = () => `Get Free Access`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const checkout_signin_to_purchase = () => `Sign in to purchase`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const checkout_processing = () => `Processing...`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const checkout_error = () => `Checkout failed. Please try again.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const checkout_error_already_purchased = () => `You already have access to this content.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const checkout_success_title = () => `Purchase Complete!`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const checkout_success_description = () => `You now have full access to this content.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const checkout_success_watch_now = () => `Start Watching`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const checkout_success_browse = () => `Continue Browsing`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const checkout_success_verifying = () => `Verifying your purchase...`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const checkout_success_error = () => `We couldn't verify your purchase right now. Check your library — your content should appear shortly.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const checkout_success_go_to_library = () => `Go to Library`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const checkout_success_listen_now = () => `Start Listening`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const checkout_success_read_now = () => `Start Reading`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const checkout_success_confirming = () => `Confirming your purchase...`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const checkout_success_confirming_description = () => `This usually takes just a few seconds. Please stay on this page.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const checkout_success_almost_there = () => `Almost there...`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const checkout_success_almost_there_description = () => `Your purchase is being processed. It should appear in your library within a few minutes.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const checkout_success_whats_next = () => `What's Next`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const checkout_success_tip_progress = () => `Pick up where you left off — your progress is saved automatically.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const checkout_success_tip_library = () => `Find all your purchases in your Library, any time.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const checkout_success_tip_devices = () => `Watch on any device — your progress syncs everywhere.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const checkout_success_expired_title = () => `Checkout session expired`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const checkout_success_expired_description = () => `Your checkout session timed out before payment was confirmed. No charge was taken — you can start over whenever you're ready.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const checkout_success_start_over = () => `Start Over`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const checkout_success_icon_alt = () => `Purchase confirmed`


/**
 * @param {{ item: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const checkout_duplicate_title = (params) => `You already own ${params.item}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const checkout_duplicate_description = () => `This second payment is being refunded in full. You don't need to do anything.`


/**
 * @param {{ name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const checkout_duplicate_go_to = (params) => `Go to ${params.name}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const checkout_arrival_title = () => `Payment received`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const checkout_arrival_unlocking = () => `Unlocking your content…`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const checkout_late_title = () => `Your payment went through`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const checkout_late_description = () => `We're still finishing up; check again in a minute.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const checkout_not_recorded_title = () => `Your payment went through, but we couldn't finish setting up your purchase.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const checkout_not_recorded_description = () => `We've been alerted and will sort it out. You don't need to pay again.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const checkout_contact_support = () => `Contact support`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const checkout_check_again = () => `Check again`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const checkout_checking = () => `Checking…`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const checkout_inactive_title = () => `This purchase is no longer active.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const checkout_inactive_payment_history = () => `See your payment history`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const checkout_refusal_owned = () => `You already own this. Reload the page to watch it.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const checkout_refusal_reload = () => `Reload`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const checkout_refusal_problem = () => `We couldn't start checkout. Please try again.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const checkout_refusal_refused = () => `We couldn't start checkout for this item.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const checkout_cancel_back = () => `Back to Content`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const nav_account = () => `Account`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const nav_library = () => `Library`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const nav_studio = () => `Studio`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const nav_log_out = () => `Log out`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const nav_register = () => `Register`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const nav_open_menu = () => `Open menu`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const nav_close_menu = () => `Close menu`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const library_title = () => `My Library`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const library_error_title = () => `Failed to load library`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const library_error_default = () => `Your library could not be loaded. Please try refreshing the page.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const library_error_unauthorized = () => `Your session may have expired. Please sign in again.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const library_error_unavailable = () => `The service is temporarily unavailable. Please try again shortly.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const library_no_thumbnail = () => `No thumbnail`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const library_empty = () => `Your library is empty.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const library_empty_description = () => `Content you purchase will appear here.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const library_browse = () => `Browse Content`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const discover_title = () => `Discover Content`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const discover_subtitle = () => `Browse premium content from creators and organizations.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const discover_search_button = () => `Search`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const discover_search_aria = () => `Search content`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const discover_error_title = () => `Failed to load content`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const discover_error_description = () => `Some content could not be loaded. Please try refreshing the page.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const discover_empty = () => `No content found. Check back soon.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const discover_empty_description = () => `Try a different search or browse all content.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const discover_empty_search_description = () => `No content matched your search. Try different keywords.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const discover_result_count_one = () => `1 result`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const discover_result_count_other = (params) => `${params.count} results`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const discover_clear_search = () => `Clear search`


/**
 * @param {{ query: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const discover_empty_search = (params) => `No content found for "${params.query}". Check back soon.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const landing_hero_title = () => `Transform Your Content Journey`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const landing_hero_tagline = () => `Discover and stream premium content from independent creators and organizations.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const landing_hero_explore = () => `Explore Content`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const landing_hero_join = () => `Join Free`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const landing_features_title = () => `Why Codex?`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const landing_feature_curated_title = () => `Curated Content`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const landing_feature_curated_desc = () => `Premium content from verified creators, organized by topic and skill level.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const landing_feature_org_title = () => `Organization Spaces`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const landing_feature_org_desc = () => `Browse complete content libraries from your favorite organizations.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const landing_feature_creators_title = () => `Creator Profiles`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const landing_feature_creators_desc = () => `Follow creators across multiple organizations and track your progress.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_title = () => `Simple, Transparent Pricing`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_subtitle = () => `Pay only for what you need. No hidden fees.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_plan_free = () => `Free`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_plan_free_price = () => `£0`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_plan_period = () => `/month`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_plan_free_feature_1 = () => `Access free content`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_plan_free_feature_2 = () => `Track your progress`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_plan_free_feature_3 = () => `Build your library`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_plan_free_cta = () => `Get Started`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_plan_creator = () => `Creator`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_plan_creator_price = () => `£19`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_plan_creator_feature_1 = () => `Create an organization`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_plan_creator_feature_2 = () => `Upload unlimited content`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_plan_creator_feature_3 = () => `Adaptive HLS streaming`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_plan_creator_feature_4 = () => `Analytics dashboard`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_plan_creator_feature_5 = () => `Custom branding`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_plan_creator_cta = () => `Start Creating`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_plan_enterprise = () => `Enterprise`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_plan_enterprise_price = () => `Custom`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_plan_enterprise_feature_1 = () => `Everything in Creator`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_plan_enterprise_feature_2 = () => `Multiple organizations`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_plan_enterprise_feature_3 = () => `Priority support`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_plan_enterprise_feature_4 = () => `Custom integrations`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_plan_enterprise_feature_5 = () => `SLA guarantee`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_plan_enterprise_cta = () => `Contact Us`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const about_title = () => `About Codex`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const about_lead = () => `Empowering independent creators to share premium content with the world.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const about_mission_title = () => `Our Mission`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const about_mission_body = () => `Codex provides a modern platform for creators and organizations to distribute high-quality video content. We handle the infrastructure so creators can focus on what they do best.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const about_creators_title = () => `For Creators`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const about_creators_body = () => `Upload, organize, and monetize your content. Set up your organization, invite team members, and build your audience with powerful tools and analytics.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const about_learners_title = () => `For Learners`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const about_learners_body = () => `Discover content from creators you trust. Track your progress, build your library, and learn at your own pace with adaptive streaming.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const about_cta = () => `Get Started`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const command_palette_label = () => `Command palette`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const command_palette_search_placeholder = () => `Search pages, content, actions...`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const command_palette_search_label = () => `Command palette search`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const command_palette_no_results = () => `No results found`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const command_palette_hint_navigate = () => `Navigate`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const command_palette_hint_select = () => `Select`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const command_palette_hint_close = () => `Close`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const command_palette_group_pages = () => `Pages`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const command_palette_group_actions = () => `Actions`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const command_palette_page_dashboard = () => `Dashboard`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const command_palette_page_content = () => `Content`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const command_palette_page_media = () => `Media`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const command_palette_page_analytics = () => `Analytics`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const command_palette_page_team = () => `Team`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const command_palette_page_customers = () => `Customers`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const command_palette_page_settings = () => `Settings`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const command_palette_page_billing = () => `Billing`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const command_palette_action_create_content = () => `Create new content`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const command_palette_action_view_site = () => `View public site`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const command_palette_action_badge = () => `Action`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const carousel_view_all = () => `View all`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const carousel_default_label = () => `Content carousel`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const carousel_scroll_left = () => `Scroll left`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const carousel_scroll_right = () => `Scroll right`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const marquee_pause = () => `Pause the moving row`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const marquee_resume = () => `Resume the moving row`


/**
 * @param {{ selected: NonNullable<unknown>, total: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const table_selected_count = (params) => `${params.selected} of ${params.total} selected`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const table_select_all = () => `Select all rows`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const table_select_row = () => `Select row`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const back_to_top = () => `Back to top`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const preview_player_error_status = () => `Error loading preview`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const video_player_loading_player = () => `Loading player…`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const player_play = () => `Play`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const player_pause = () => `Pause`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const player_unmute = () => `Unmute`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const player_mute = () => `Mute`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const player_fullscreen = () => `Fullscreen`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const player_tap_for_sound = () => `Tap for sound`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const player_captions = () => `Captions`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const player_seek = () => `Seek`


/**
 * @param {{ time: NonNullable<unknown>, duration: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const player_time = (params) => `${params.time} of ${params.duration}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const player_controls = () => `Film controls`


/**
 * @param {{ title: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const player_named = (params) => `${params.title} player`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const player_loading = () => `Loading the film`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const player_error = () => `This film could not be played.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const player_error_format = () => `This browser cannot play this film. Try another browser.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const player_watch_again = () => `Watch again`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const player_close = () => `Close video`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const player_intro_video = () => `Intro video`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const nav_badge_items = (params) => `${params.count} items`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_sidebar_admin = () => `Admin`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_sidebar_owner = () => `Owner`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const search_placeholder = () => `Search...`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const search_clear = () => `Clear search`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const search_recent = () => `Recent`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const search_clear_button = () => `Clear`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const search_screen = () => `Search`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const search_cancel = () => `Cancel`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const search_close = () => `Close`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const search_clear_words = () => `Clear the words`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const search_kind_videos = () => `Videos`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const search_kind_recordings = () => `Recordings`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const search_kind_articles = () => `Articles`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const search_kind_portals = () => `Portals`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const search_kind_one_video = () => `Video`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const search_kind_one_audio = () => `Recording`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const search_kind_one_written = () => `Article`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const search_kind_one_portal = () => `Portal`


/**
 * @param {{ org: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const search_field_all = (params) => `Search all of ${params.org}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const search_field_library = () => `Search your library`


/**
 * @param {{ what: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const search_field_kind_in_library = (params) => `Search ${params.what} in your library`


/**
 * @param {{ what: NonNullable<unknown>, topic: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const search_field_kind_in_topic = (params) => `Search ${params.what} in ${params.topic}`


/**
 * @param {{ what: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const search_field_kind = (params) => `Search ${params.what}`


/**
 * @param {{ topic: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const search_field_topic = (params) => `Search ${params.topic}`


/**
 * @param {{ maker: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const search_field_maker = (params) => `Search ${params.maker}’s work`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const search_chip_library = () => `In your library`


/**
 * @param {{ kind: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const search_chip_kind = (params) => `In ${params.kind}`


/**
 * @param {{ maker: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const search_chip_maker = (params) => `By ${params.maker}`


/**
 * @param {{ label: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const search_chip_remove = (params) => `${params.label}, remove`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const search_bit_library = () => `your library`


/**
 * @param {{ maker: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const search_bit_maker = (params) => `by ${params.maker}`


/**
 * @param {{ where: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const search_in = (params) => `in ${params.where}`


/**
 * @param {{ org: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const search_in_all = (params) => `in all of ${params.org}`


/**
 * @param {{ org: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const search_searching_all = (params) => `Searching all of ${params.org}`


/**
 * @param {{ org: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const search_all = (params) => `Search all of ${params.org}`


/**
 * @param {{ org: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const search_all_count_one = (params) => `Search all of ${params.org}: 1 result`


/**
 * @param {{ org: NonNullable<unknown>, count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const search_all_count = (params) => `Search all of ${params.org}: ${params.count} results`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const search_scope_label = () => `Searching in`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const search_filters = () => `Filters`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const search_filters_on = (params) => `Filters, ${params.count} on`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const search_recent_heading = () => `Recent searches`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const search_recent_clear = () => `Clear all`


/**
 * @param {{ q: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const search_recent_remove = (params) => `Remove ${params.q} from recent searches`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const search_popular = () => `Popular this week`


/**
 * @param {{ kind: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const search_popular_kind = (params) => `Popular in ${params.kind}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const search_topics = () => `Topics`


/**
 * @param {{ kind: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const search_topics_kind = (params) => `${params.kind} by topic`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const search_made_by = () => `Made by`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const search_pieces_one = (params) => `${params.count} piece`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const search_pieces = (params) => `${params.count} pieces`


/**
 * @param {{ title: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const search_ask_included = (params) => `${params.title} is included with your membership.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const search_ask_look_inside = () => `Look inside`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const search_ask_members_one = () => `Members can play 1 more piece.`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const search_ask_members = (params) => `Members can play ${params.count} more pieces.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const search_ask_membership = () => `See membership`


/**
 * @param {{ q: NonNullable<unknown>, where: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const search_count_one = (params) => `1 result for “${params.q}” ${params.where}`


/**
 * @param {{ count: NonNullable<unknown>, q: NonNullable<unknown>, where: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const search_count = (params) => `${params.count} results for “${params.q}” ${params.where}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const search_best = () => `Best match`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const search_the_one = () => `The one match`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const search_see_all = (params) => `See all ${params.count}`


/**
 * @param {{ what: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const search_more_kind = (params) => `More ${params.what}`


/**
 * @param {{ count: NonNullable<unknown>, total: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const search_show_more = (params) => `Show ${params.count} more of ${params.total}`


/**
 * @param {{ org: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const search_outside_heading = (params) => `In the rest of ${params.org}`


/**
 * @param {{ org: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const search_outside_one = (params) => `One more in the rest of ${params.org}`


/**
 * @param {{ count: NonNullable<unknown>, org: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const search_outside_many = (params) => `${params.count} more in the rest of ${params.org}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const search_hint_topic = () => `Topic: `


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const search_hint_maker = () => `Made by `


/**
 * @param {{ q: NonNullable<unknown>, where: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const search_none = (params) => `Nothing matches “${params.q}”${params.where}.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const search_none_spell = () => `Check the spelling, or try a shorter word.`


/**
 * @param {{ what: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const search_none_all_instead = (params) => `instead of ${params.what}.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const search_none_topic = () => `Or start from a topic:`


/**
 * @param {{ min: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const search_floor = (params) => `Type ${params.min} letters or more to search.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const search_loading = () => `Searching…`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const search_failed = () => `Search didn’t answer, so nothing here is known yet. Your words are kept.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const search_retry = () => `Try again`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const search_start_failed = () => `This part didn’t load.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const search_practices_one = () => `1 practice`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const search_practices = (params) => `${params.count} practices`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const search_filter_kind = () => `Kind`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const search_filter_every_kind = () => `Every kind`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const search_filter_yours = () => `Yours`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const search_filter_topic = () => `Topic`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const search_filter_maker = () => `Made by`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const search_filter_show_one = () => `Show 1 result`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const search_filter_show = (params) => `Show ${params.count} results`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const search_filter_none = () => `Nothing matches`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const search_enter = () => `Enter`


/**
 * @param {{ q: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const search_results_live_none = (params) => `Nothing for “${params.q}”`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const brand_legibility_adjusted = (params) => `${params.count} adjusted`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const brand_legibility_title = () => `How your colours read`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const brand_legibility_links = () => `Links and tabs`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const brand_legibility_link_states = () => `Hovered and pressed links`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const brand_legibility_brand_text = () => `Labels in your brand colour`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const brand_legibility_focus = () => `Focus outline`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const brand_legibility_halo = () => `Focus halo`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const brand_legibility_hover = () => `Hovered buttons`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const brand_legibility_hover_detail = () => `Label follows the hover colour`


/**
 * @param {{ ratio: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const brand_legibility_as_picked = (params) => `As you picked it · ${params.ratio}`


/**
 * @param {{ before: NonNullable<unknown>, after: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const brand_legibility_darkened_little = (params) => `Darkened a little to read on light pages · ${params.before} → ${params.after}`


/**
 * @param {{ before: NonNullable<unknown>, after: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const brand_legibility_darkened_lot = (params) => `Darkened a lot to read on light pages · ${params.before} → ${params.after}`


/**
 * @param {{ before: NonNullable<unknown>, after: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const brand_legibility_lightened_little = (params) => `Lightened a little to read on dark pages · ${params.before} → ${params.after}`


/**
 * @param {{ before: NonNullable<unknown>, after: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const brand_legibility_lightened_lot = (params) => `Lightened a lot to read on dark pages · ${params.before} → ${params.after}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const brand_legibility_set_dark = () => `Dark pages use your light brand colour. Pick a dark-mode colour above to choose your own.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const brand_editor_auto = () => `Auto`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const brand_editor_customize = () => `Customize`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const content_form_tags = () => `Tags`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const content_form_optional = () => `Optional`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const content_form_tags_placeholder = () => `Add tags...`


/**
 * @param {{ max: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const content_form_tags_hint = (params) => `Press Enter or comma to add. Max ${params.max} chars each.`


/**
 * @param {{ tag: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const content_form_tags_remove = (params) => `Remove tag ${params.tag}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const sidebar_home = () => `Home`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const sidebar_discover = () => `Discover`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const sidebar_explore = () => `Explore`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const sidebar_creators = () => `Creators`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const sidebar_pricing = () => `Pricing`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const sidebar_library = () => `Library`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const sidebar_search = () => `Search`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const sidebar_sign_in = () => `Sign In`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const sidebar_register = () => `Register`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const sidebar_theme_light = () => `Light theme`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const sidebar_theme_dark = () => `Dark theme`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const frame_search_everything = () => `Search everything`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const frame_search_videos = () => `Search videos`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const frame_search_recordings = () => `Search recordings`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const frame_search_articles = () => `Search articles`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const frame_search_portals = () => `Search portals`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const frame_badge_saved = () => `Something saved`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const frame_your_portals = () => `Your portals`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const frame_all_portals = (params) => `All ${params.count} portals`


/**
 * @param {{ percent: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const frame_portal_progress = (params) => `${params.percent}% done`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const frame_history = () => `History`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const frame_history_empty = () => `Nothing yet. What you finish here shows here.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const frame_history_failed = () => `Your history could not be read just now.`


/**
 * @param {{ when: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const frame_history_finished_when = (params) => `Finished ${params.when}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const frame_history_see_all = () => `See all`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const frame_fold_sidebar = () => `Fold the sidebar`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const frame_open_sidebar = () => `Open the sidebar`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const frame_keep_sidebar_open = () => `Keep the sidebar open`


/**
 * @param {{ place: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const frame_action_bar = (params) => `Action bar, ${params.place}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const frame_kinds = () => `Watch, Listen or Read`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const frame_this_page = () => `this page`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const frame_kind_watch = () => `Watch`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const frame_kind_listen = () => `Listen`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const frame_kind_read = () => `Read`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const frame_you = () => `You`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const mobile_more = () => `More`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const mobile_search = () => `Search`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const command_palette_placeholder = () => `Search content, creators...`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const command_palette_recent = () => `Recent`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const command_palette_content = () => `Content`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const command_palette_creators = () => `Creators`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const discover_clear_all = () => `Clear all`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const discover_filter_all = () => `All`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const discover_filter_article = () => `Article`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const discover_filter_audio = () => `Audio`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const discover_filter_video = () => `Video`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const discover_sort_newest = () => `Newest`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const discover_sort_oldest = () => `Oldest`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const discover_sort_title = () => `A–Z`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const explore_filter_featured_heading = () => `Featured`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const explore_filter_featured_only = () => `Featured only`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const explore_filter_type_heading = () => `Content type`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const explore_sort_heading = () => `Sort by`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const library_filter_group_access = () => `Access`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const library_filter_group_progress = () => `Progress`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const library_filter_group_type = () => `Type`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const yl_title = () => `Your library`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const yl_part_progress = () => `In progress`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const yl_part_portals = () => `Your portals`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const yl_part_saved = () => `Saved`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const yl_part_bought = () => `Bought`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const yl_part_finished = () => `Finished`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const yl_part_history = () => `History`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const yl_short_portals = () => `Portals`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const yl_everything = () => `Everything`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const yl_parts_label = () => `Your library`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const yl_see_all = () => `See all`


/**
 * @param {{ part: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const yl_see_all_part = (params) => `See all of ${params.part}`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const yl_head_progress = (params) => `${params.count} in progress`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const yl_head_portals_one = () => `1 portal`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const yl_head_portals = (params) => `${params.count} portals`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const yl_head_saved = (params) => `${params.count} saved`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const yl_head_bought = (params) => `${params.count} bought`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const yl_head_finished = (params) => `${params.count} finished`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const yl_head_none = () => `Nothing here yet.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const yl_things_one = () => `1 thing`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const yl_things = (params) => `${params.count} things`


/**
 * @param {{ things: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const yl_part_line = (params) => `${params.things}.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const yl_none_progress = () => `Nothing in progress yet.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const yl_none_portals = () => `No portals yet.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const yl_none_saved = () => `Nothing saved yet.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const yl_none_bought = () => `Nothing bought yet.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const yl_none_finished = () => `Nothing finished yet.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const yl_none_history = () => `Nothing finished yet.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const yl_empty_progress = () => `Play anything and it waits here, where you left it.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const yl_empty_portals = () => `A portal is a path of practices, walked in order. The ones you enter wait here, at your place.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const yl_empty_saved = () => `Tap Save on anything to keep it here for later.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const yl_empty_bought = () => `What you buy is yours to keep, and lives here.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const yl_empty_finished = () => `What you play to the end shows here, to come back to.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const yl_empty_history = () => `What you play to the end shows here, to come back to.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const yl_not_yet = () => `Not here yet:`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const yl_not_yet_many = () => `What you start, save, buy or finish lands here, and stays.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const yl_first_heading = () => `Your library will grow here`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const yl_first_line = () => `What you start, save or buy lands here, and stays.`


/**
 * @param {{ org: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const yl_first_browse = (params) => `Browse ${params.org}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const yl_line_finished = () => `Finished`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const yl_line_part_way = () => `Part-way through`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const yl_when_week = () => `This week`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const yl_when_last_week = () => `Last week`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const yl_when_earlier = () => `Earlier`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const yl_order = () => `Order`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const yl_order_recent = () => `Most recent`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const yl_order_progress = () => `Last played`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const yl_order_portals = () => `Last walked`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const yl_order_saved = () => `Last saved`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const yl_order_bought = () => `Last bought`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const yl_order_finished = () => `Last finished`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const yl_order_history = () => `Last finished`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const yl_order_new = () => `Newest`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const yl_order_short = () => `Shortest`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const yl_order_az = () => `A to Z`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const yl_kind = () => `Kind`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const yl_kind_all = () => `All`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const yl_topic = () => `Topic`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const yl_topic_all = () => `All topics`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const yl_filters = () => `Filters`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const yl_filters_on = (params) => `Filters, ${params.count} on`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const yl_clear = () => `Clear`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const yl_clear_filters = () => `Clear the filters`


/**
 * @param {{ shown: NonNullable<unknown>, things: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const yl_of = (params) => `${params.shown} of ${params.things}`


/**
 * @param {{ shown: NonNullable<unknown>, things: NonNullable<unknown>, said: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const yl_sum = (params) => `${params.shown} of ${params.things}: ${params.said}.`


/**
 * @param {{ shown: NonNullable<unknown>, things: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const yl_sum_plain = (params) => `${params.shown} of ${params.things}.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const yl_said_video = () => `videos`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const yl_said_audio = () => `recordings`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const yl_said_written = () => `articles`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const yl_said_portal = () => `portals`


/**
 * @param {{ topic: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const yl_said_in = (params) => `in ${params.topic}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const yl_said_new = () => `newest first`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const yl_said_short = () => `shortest first`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const yl_said_az = () => `A to Z`


/**
 * @param {{ said: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const yl_none_left = (params) => `Nothing here is ${params.said}.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const yl_none_left_plain = () => `Nothing here is like that.`


/**
 * @param {{ things: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const yl_show = (params) => `Show ${params.things}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const yl_show_none = () => `Nothing matches`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const yl_done = () => `Done`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const yl_search = () => `Search your library`


/**
 * @param {{ parts: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const yl_failed = (params) => `${params.parts} didn’t load, so nothing there is known yet.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const yl_failed_all = () => `Your library didn’t load, so nothing here is known yet.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const yl_retry = () => `Try again`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const yl_clear_history = () => `Clear your history`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const yl_clear_history_failed = () => `Your history wasn’t cleared. Try again.`


/**
 * @param {{ a: NonNullable<unknown>, b: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const yl_and = (params) => `${params.a} and ${params.b}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const yl_loading = () => `Loading your library`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const earnings_page_title = () => `Earnings & Payouts`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const earnings_page_subtitle = () => `Your creator earnings across all organisations`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const earnings_connect_not_started_title = () => `Set up payouts`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const earnings_connect_not_started_body = () => `Connect a Stripe account to receive your earnings.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const earnings_connect_cta = () => `Connect Stripe`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const earnings_connect_incomplete_title = () => `Finish connecting Stripe`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const earnings_connect_incomplete_body = () => `Your onboarding is incomplete. Return to Stripe to finish setting up your account.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const earnings_connect_resume_cta = () => `Resume onboarding`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const earnings_connect_pending_title = () => `Payout account under review`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const earnings_connect_pending_body = () => `Stripe has paused your payouts while it reviews your account. Your earnings are kept for you until it's done.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const earnings_connect_enabled_title = () => `Payout account connected`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const earnings_connect_dashboard_cta = () => `Open Stripe dashboard`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const earnings_connect_sync_cta = () => `Refresh status`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const earnings_connect_syncing = () => `Syncing…`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const earnings_connect_return_success = () => `Stripe connected — refreshing your status.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const earnings_connect_return_refresh = () => `Onboarding incomplete — please try again.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const earnings_kpi_earned_period = () => `Earned this period`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const earnings_kpi_total_earned = () => `Total earned`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const earnings_kpi_in_transit = () => `In transit`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const earnings_kpi_needs_attention = () => `Needs attention`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const earnings_kpi_needs_attention_suffix = (params) => `${params.count} payout`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const earnings_payouts_title = () => `Payout history`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const earnings_payouts_empty = () => `No payouts yet`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const earnings_payouts_empty_description = () => `Your payouts will appear here once transfers have been processed.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const earnings_payouts_col_date = () => `Date`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const earnings_payouts_col_amount = () => `Amount`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const earnings_payouts_col_status = () => `Status`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const earnings_payouts_col_source = () => `Source`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const earnings_payouts_col_org = () => `Organisation`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const earnings_payouts_filter_status_all = () => `All statuses`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const earnings_payouts_filter_status_paid = () => `Paid`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const earnings_payouts_filter_status_pending = () => `Pending`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const earnings_payouts_filter_status_failed = () => `Failed`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const earnings_payouts_filter_source_all = () => `All sources`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const earnings_payouts_filter_source_subscription = () => `Subscriptions`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const earnings_payouts_filter_source_content = () => `Content sales`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const earnings_status_paid = () => `Paid`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const earnings_status_pending = () => `Pending`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const earnings_status_failed = () => `Failed`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const earnings_status_in_transit = () => `In transit`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const earnings_status_cancelled = () => `Cancelled`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const earnings_connect_return_sync_failed = () => `Could not refresh your Stripe status — please use the Refresh status button.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const earnings_connect_status_load_failed = () => `Could not load your payout status. Please refresh the page.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const earnings_connect_status_load_failed_retry = () => `Retry`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const earnings_kpi_load_error = () => `Could not load earnings data.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const earnings_kpi_retry = () => `Retry`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const earnings_payouts_load_error = () => `Could not load payout history.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const earnings_payouts_retry = () => `Retry`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const earnings_status_reversed = () => `Reversed`


/**
 * @param {{ total: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const earnings_connect_not_started_waiting = (params) => `${params.total} is waiting for you. Connect a Stripe account to receive it. It's kept for you until then.`


/**
 * @param {{ total: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const earnings_connect_incomplete_waiting = (params) => `${params.total} is waiting for you. Your onboarding is incomplete. Return to Stripe to finish setting up your account.`


/**
 * @param {{ total: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const earnings_connect_pending_waiting = (params) => `${params.total} is waiting for you. Stripe has paused your payouts while it reviews your account. Your earnings are kept for you until it's done, and money already in your Stripe balance stays there until then.`


/**
 * @param {{ date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const earnings_waiting_since = (params) => `Waiting since ${params.date}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const earnings_waiting_owner_share = () => `· organisation's share, as owner`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const earnings_waiting_own_sales = () => `Your own sales`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const earnings_bank_next_payout = () => `Next bank payout`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const earnings_bank_in_stripe = () => `In your Stripe balance`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const earnings_bank_hold_sentence = () => `Each sale's money stays in your Stripe balance for 14 days, in case of a refund, then goes to your bank.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const earnings_bank_nothing_waiting = () => `Nothing is waiting to go to your bank. Each new sale's money stays in your Stripe balance for 14 days, in case of a refund, then goes to your bank.`


/**
 * @param {{ amount: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const earnings_bank_covering_sentence = (params) => `A refund or chargeback took back ${params.amount}. Your Stripe balance covered it, so the next ${params.amount} of your sales stays in Stripe instead of going to your bank.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const earnings_bank_check_failed = () => `We couldn't check your Stripe balance just now, so the next bank payout isn't shown.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const earnings_bank_check_retry = () => `Retry`


/**
 * @param {{ date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const earnings_bank_goes_on = (params) => `Goes to your bank on ${params.date}`


/**
 * @param {{ date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const earnings_bank_sent_on = (params) => `Sent to your bank on ${params.date}`


/**
 * @param {{ date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const earnings_bank_due_on = (params) => `Due to your bank on ${params.date}`


/**
 * @param {{ what: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const earnings_bank_towards_all = (params) => `Went towards ${params.what}`


/**
 * @param {{ towards: NonNullable<unknown>, what: NonNullable<unknown>, rest: NonNullable<unknown>, date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const earnings_bank_towards_part_goes = (params) => `${params.towards} went towards ${params.what}. ${params.rest} goes to your bank on ${params.date}`


/**
 * @param {{ towards: NonNullable<unknown>, what: NonNullable<unknown>, rest: NonNullable<unknown>, date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const earnings_bank_towards_part_went = (params) => `${params.towards} went towards ${params.what}. ${params.rest} went to your bank on ${params.date}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const earnings_towards_what_chargeback = () => `the chargeback`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const earnings_towards_what_refund = () => `the refund`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const earnings_towards_what_unknown = () => `a refund or chargeback`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const earnings_bank_paused = () => `In your Stripe balance until Stripe has finished`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const earnings_bank_waiting_not_started = () => `Waiting for you to set up payouts`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const earnings_bank_waiting_incomplete = () => `Waiting for you to finish setup`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const earnings_bank_waiting_paused = () => `Waiting while Stripe reviews your account`


/**
 * @param {{ date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const earnings_bank_taken_back_chargeback = (params) => `Taken back for a chargeback on ${params.date}`


/**
 * @param {{ date: NonNullable<unknown>, paidBackOn: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const earnings_bank_taken_back_chargeback_paid_back = (params) => `Taken back for a chargeback on ${params.date}, then paid back on ${params.paidBackOn}`


/**
 * @param {{ date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const earnings_bank_taken_back_refund = (params) => `Taken back for a refund on ${params.date}`


/**
 * @param {{ date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const earnings_bank_cancelled_for_chargeback = (params) => `Held for a chargeback, cancelled when it was lost on ${params.date}`


/**
 * @param {{ date: NonNullable<unknown>, paidBackOn: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const earnings_bank_cancelled_for_chargeback_paid_back = (params) => `Held for a chargeback, cancelled when it was lost on ${params.date}, then paid back on ${params.paidBackOn}`


/**
 * @param {{ title: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const earnings_bank_pays_back_titled = (params) => `Paid back: the chargeback on ‘${params.title}’ was decided for us`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const earnings_bank_pays_back = () => `Paid back: the chargeback was decided for us`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const earnings_money_minus = () => `minus`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const earnings_negative_aria = () => `Stripe balance below zero`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const earnings_negative_title = () => `Your Stripe balance is`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const earnings_negative_body = () => `Bank payouts resume once it's back above zero. New earnings go towards it first, and each sale still waits its 14 days.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const earnings_negative_cause = () => `A refund or chargeback took back money that had already gone to your bank. If a chargeback is decided for us, that money is paid back to you.`


/**
 * @param {{ what: NonNullable<unknown>, amount: NonNullable<unknown>, date: NonNullable<unknown>, more: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const earnings_negative_cause_chargeback = (params) => `A chargeback on ${params.what} took back ${params.amount} on ${params.date}${params.more}, after that money had gone to your bank. If the bank decides for us, the ${params.amount} is paid back to you.`


/**
 * @param {{ what: NonNullable<unknown>, amount: NonNullable<unknown>, date: NonNullable<unknown>, more: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const earnings_negative_cause_refund = (params) => `A refund on ${params.what} took back ${params.amount} on ${params.date}${params.more}, after that money had gone to your bank.`


/**
 * @param {{ title: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const earnings_cause_titled = (params) => `‘${params.title}’`


/**
 * @param {{ title: NonNullable<unknown>, organisation: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const earnings_cause_titled_in = (params) => `‘${params.title}’ (${params.organisation})`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const earnings_cause_untitled = () => `one of your sales`


/**
 * @param {{ organisation: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const earnings_cause_untitled_in = (params) => `one of your sales (${params.organisation})`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const earnings_cause_more_one = () => `, along with one other take-back`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const earnings_cause_more_many = (params) => `, along with ${params.count} other take-backs`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const earnings_negative_rule_writes_off_label = () => `£50 or less:`


/**
 * @param {{ date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const earnings_negative_rule_writes_off = (params) => `if it's still below zero on ${params.date}, we'll write off what's left. We never take it from your bank account.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const earnings_negative_rule_invoice_label = () => `Over £50:`


/**
 * @param {{ date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const earnings_negative_rule_invoice = (params) => `if more than £50 is still owed on ${params.date}, we'll send you an invoice for what's left. We never take it from your bank account.`


/**
 * @param {{ date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const earnings_switchover_notice = (params) => `Since ${params.date}, each sale's money stays in your Stripe balance for 14 days before it goes to your bank, in case of a refund. Sales from the last 14 days follow the same rule.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const email_creator_connect_needed_subject = () => `Action required: connect Stripe to receive your payout`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const email_creator_connect_needed_body = () => `A payout is waiting for you. Connect your Stripe account to receive it.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const email_payout_released_subject = () => `Your payout is on its way`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const email_payout_released_body = () => `Your pending earnings have been transferred to your Stripe account.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_section_catalogue = () => `Catalogue`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_section_audience = () => `Audience`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_section_money = () => `Money`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_section_organisation = () => `Organisation`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const team_description = () => `The people who can sign in to this studio. Invite collaborators, choose what each of them is allowed to change, and remove access when someone moves on.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const settings_description = () => `The details your audience sees and the address your emails come from — your organisation name, support email, timezone and social links.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const settings_email_templates_title = () => `Email templates`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const settings_email_templates_description = () => `Branded defaults for every transactional and marketing email your organisation sends. Global templates handle these today; per-organisation overrides land here.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_customers_description = () => `Everyone who has bought from you, what they have spent, and when they joined. Open a customer to see their purchase history or to grant complimentary access.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const subscribers_title = () => `Subscribers`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const subscribers_description = () => `Everyone on a recurring plan, grouped by the tier they joined. Show cancelled subscribers to see who has lapsed and when.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const sales_title = () => `Sales`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const sales_description = () => `Every purchase and subscription payment taken in the selected period, including refunds and disputes. Your share is what reaches the organisation after platform fees.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const sales_personal_description = () => `Sales of your own content, outside any organisation.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const sales_export_csv = () => `Export CSV`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const sales_kpi_gross = () => `Gross`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const sales_kpi_share = () => `Your share`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const sales_kpi_refunded = () => `Refunded`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const sales_kpi_count = () => `Sales count`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const sales_kpi_load_error = () => `Couldn't load your sales totals.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const sales_filter_range = () => `Date range`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const sales_filter_range_7 = () => `Last 7 days`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const sales_filter_range_30 = () => `Last 30 days`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const sales_filter_range_90 = () => `Last 90 days`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const sales_filter_range_all = () => `All time`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const sales_filter_status = () => `Status`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const sales_filter_status_all = () => `All statuses`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const sales_status_completed = () => `Completed`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const sales_status_pending = () => `Pending`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const sales_status_failed = () => `Failed`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const sales_status_refunded = () => `Refunded`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const sales_status_disputed = () => `Disputed`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const sales_col_date = () => `Date`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const sales_col_customer = () => `Customer`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const sales_col_content = () => `Content`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const sales_col_amount = () => `Amount`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const sales_col_share = () => `Your share`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const sales_col_status = () => `Status`


/**
 * @param {{ amount: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const sales_item_share = (params) => `Your share ${params.amount}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const sales_pagination_label = () => `Sales pagination`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const sales_pagination_total_one = () => `· 1 sale`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const sales_pagination_total_other = (params) => `· ${params.count} sales`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const sales_load_error = () => `Couldn't load your sales.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const sales_retry = () => `Try again`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const sales_empty_filtered_title = () => `No sales match`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const sales_empty_filtered_description = () => `Try widening the date range or clearing the status filter.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const sales_personal_empty_title = () => `No sales yet`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const sales_personal_empty_description = () => `Sales appear here once someone buys your content. Publish something to sell, and set up payouts so the money reaches you.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const sales_personal_empty_publish = () => `Publish content`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const sales_personal_empty_payouts = () => `Set up payouts`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const payouts_title = () => `Payouts`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const payouts_description = () => `Every transfer Stripe has made on your behalf, plus anything still in transit. Each subscription invoice splits into an organisation fee and one creator-share row per beneficiary.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const payouts_held_label = () => `Held for 14 days`


/**
 * @param {{ amount: NonNullable<unknown>, date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const payouts_held_next = (params) => `Next to your bank: ${params.amount} on ${params.date}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const payouts_held_covering = () => `All of it is covering the chargeback first (see below).`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const payouts_held_check_failed = () => `We couldn't check your Stripe balance just now, so what's held isn't shown.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const payouts_held_retry = () => `Try again`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const payouts_held_too_many = () => `More recent sales than this card can add up, so no total is shown. Each row's bank date is in the table.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const payouts_negative_body = () => `Bank payouts are paused, including this organisation's share, and resume once it's back above zero. New earnings go towards it first, and each sale still waits its 14 days.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const payouts_negative_cause = () => `A refund or chargeback took back money that had already gone to your bank. If a chargeback is decided for us, that money is paid back to you.`


/**
 * @param {{ what: NonNullable<unknown>, amount: NonNullable<unknown>, date: NonNullable<unknown>, more: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const payouts_negative_cause_here_chargeback = (params) => `A chargeback on ${params.what} took back ${params.amount} of the organisation's share on ${params.date}${params.more}, after that money had gone to your bank. If the bank decides for us, it is paid back to you.`


/**
 * @param {{ what: NonNullable<unknown>, amount: NonNullable<unknown>, date: NonNullable<unknown>, more: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const payouts_negative_cause_here_refund = (params) => `A refund on ${params.what} took back ${params.amount} of the organisation's share on ${params.date}${params.more}, after that money had gone to your bank.`


/**
 * @param {{ what: NonNullable<unknown>, amount: NonNullable<unknown>, date: NonNullable<unknown>, more: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const payouts_negative_cause_elsewhere_chargeback = (params) => `A chargeback on ${params.what} took back ${params.amount} on ${params.date}${params.more}, after that money had gone to your bank. If the bank decides for us, it is paid back to you.`


/**
 * @param {{ what: NonNullable<unknown>, amount: NonNullable<unknown>, date: NonNullable<unknown>, more: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const payouts_negative_cause_elsewhere_refund = (params) => `A refund on ${params.what} took back ${params.amount} on ${params.date}${params.more}, after that money had gone to your bank.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const payouts_cause_untitled_here = () => `one of the organisation's sales`


/**
 * @param {{ type: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const payouts_type_paid_back = (params) => `${params.type} · paid back`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const payouts_cause_other_org = () => `a sale in another organisation`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const payouts_cause_own_sale = () => `one of your own sales`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const payouts_negative_cta = () => `See your earnings`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const billing_description = () => `What your catalogue has earned all-time, and where your own Codex subscription is billed. Open the Stripe portal to update your card or download invoices.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const categories_title = () => `Categories`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const categories_description = () => `Curate the topics that power the Browse by topic rail on your landing page. They appear in the order you set here.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_revenue_share_title = () => `Team revenue share`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_revenue_share_description = () => `Negotiate per-creator splits on subscription and content-purchase revenue. Every share is calculated against post-platform revenue — the platform fee is taken first, and the share applies to what remains.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_pricing_faq_title = () => `Pricing FAQ`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_pricing_faq_description = () => `The questions answered on your public pricing page, in the order visitors read them. Reorder or rewrite them to match how you actually sell.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const team_meta_members = () => `Members`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const team_load_failed = () => `We couldn't load your team.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const team_load_failed_again = () => `We still couldn't load your team.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const team_load_retry_ok = () => `Team loaded.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_subscriptions_title = () => `Subscriptions`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_subscriptions_description = () => `The Stripe account payouts land in, and the tiers your audience can join. Nothing can be charged until Stripe confirms that both charges and payouts are enabled.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const money_setup_stripe_missing_title = () => `Set up payments before you can be paid`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const money_setup_stripe_missing_description = () => `Stripe holds and transfers the money for every subscription and purchase. Connect an account and your tiers switch on straight after.`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const money_setup_stripe_missing_subscribers_title = (params) => `${params.count} paying subscribers and nowhere to send the money`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const money_setup_stripe_missing_subscribers_title_one = () => `1 paying subscriber and nowhere to send the money`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const money_setup_stripe_missing_subscribers_description = () => `Nothing can be transferred until Stripe verifies an account. Existing subscriptions keep billing, but the payouts have nowhere to land.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const money_setup_stripe_missing_cta = () => `Connect Stripe`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const money_setup_stripe_incomplete_title = () => `Stripe still needs a few details`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const money_setup_stripe_incomplete_description = () => `Charges and payouts stay off until Stripe finishes verifying you.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const money_setup_stripe_incomplete_cta = () => `Finish Stripe setup`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const money_setup_stripe_blocked_title = () => `Stripe has paused payouts on this account`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const money_setup_stripe_blocked_description = () => `Stripe needs something from you before money can move again.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const money_setup_stripe_blocked_cta = () => `Open Stripe requirements`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const money_setup_stripe_unknown_title = () => `We couldn't reach Stripe just now`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const money_setup_stripe_unknown_description = () => `Usually temporary — the status below may be out of date.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const money_setup_stripe_unknown_cta = () => `Retry`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const money_setup_stripe_unknown_link_cta = () => `Check payment settings`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const money_setup_stripe_unknown_ok = () => `Stripe confirmed this account — charges and payouts are on.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const money_setup_stripe_unknown_error = () => `Still couldn't reach Stripe. The status below may be out of date; try again in a moment.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const money_setup_no_tiers_title = () => `Payments are live — now add a tier`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const money_setup_no_tiers_description = () => `People need something to subscribe to.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const money_setup_no_tiers_cta = () => `Create a tier`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const money_setup_live_title = () => `Payments are live`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const money_setup_live_description = () => `Stripe has verified the account. Add your first tier and people can start subscribing.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const money_setup_refresh_title = () => `Setup wasn't finished`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const money_setup_refresh_description = () => `You left Stripe before it had everything it needs. Pick up where you left off — nothing was lost.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const money_setup_refresh_cta = () => `Resume Stripe setup`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const money_setup_load_failed = () => `We couldn't load your payout account.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const money_setup_load_failed_retry = () => `Retry`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const money_setup_load_failed_retrying = () => `Retrying…`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const money_setup_load_failed_again = () => `We still couldn't load your payout account.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const money_setup_load_retry_ok = () => `Payout account loaded.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tiers_load_failed = () => `We couldn't load your tiers.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tiers_load_failed_again = () => `We still couldn't load your tiers.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tiers_load_retry_ok = () => `Tiers loaded.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_settings_load_failed = () => `We couldn't load your subscription settings.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_settings_load_failed_again = () => `We still couldn't load your subscription settings.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_settings_load_retry_ok = () => `Subscription settings loaded.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_stats_load_failed = () => `We couldn't load your subscriber numbers.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_stats_load_failed_again = () => `We still couldn't load your subscriber numbers.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_stats_load_retry_ok = () => `Subscriber numbers loaded.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_connect_disabled = () => `Disabled by Stripe`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_connect_unverified = () => `Status unverified`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_connect_onboard_error = () => `Could not start Stripe onboarding. Try again in a moment.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_connect_dashboard_error = () => `Could not open the Stripe dashboard.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_connect_dashboard_test_error = () => `The Stripe dashboard is unavailable for seed and test accounts. Connect a real Stripe account to reach it.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tier_recommended = () => `Recommended`


/**
 * @param {{ name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tier_recommended_toggle = (params) => `Mark ${params.name} as recommended`


/**
 * @param {{ name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tier_recommended_set = (params) => `${params.name} is now the recommended tier`


/**
 * @param {{ name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tier_recommended_removed = (params) => `${params.name} is no longer recommended`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tier_update_error = () => `Could not update the tier`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tier_save_error = () => `Could not save the tier`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tier_save_in_progress = () => `This tier is still being created. Try again in a moment.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tier_save_unknown = () => `We couldn't confirm the tier was saved. Check your tiers before trying again.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const agreement_share_missing = () => `No share recorded`


/**
 * @param {{ time: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const course_plan_retry_after = (params) => `Stripe couldn't save this plan, and nothing was saved. You can try again after ${params.time}.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tier_delete_error = () => `Could not delete the tier`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_feature_toggle_error = () => `Could not change the subscriptions setting`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tier_name_placeholder = () => `e.g. Basic, Pro, Premium`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tier_description_placeholder = () => `What subscribers get at this tier`


/**
 * @param {{ percent: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tier_annual_saving = (params) => `Annual saves ${params.percent}%`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tier_subscribers = (params) => `${params.count} subscribers`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tier_subscribers_one = () => `1 subscriber`


/**
 * @param {{ name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tier_contents_link_aria = (params) => `What's in ${params.name}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tier_copy_label = () => `Include everything from…`


/**
 * @param {{ counts: NonNullable<unknown>, price: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tier_copy_option_desc = (params) => `${params.counts} · ${params.price}/mo`


/**
 * @param {{ price: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tier_copy_option_price = (params) => `${params.price}/mo`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tier_copy_none = () => `Nothing`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tier_copy_none_desc = () => `Start empty and tick films and courses later`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tier_copy_hint = () => `Copies what that tier includes today. Later changes to it don't carry over.`


/**
 * @param {{ name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tier_items_title = (params) => `What's in ${params.name}`


/**
 * @param {{ name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tier_items_description_one = (params) => `Tick the films and courses ${params.name} includes. Changes reach ${params.name}'s 1 subscriber as soon as you save.`


/**
 * @param {{ name: NonNullable<unknown>, count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tier_items_description_other = (params) => `Tick the films and courses ${params.name} includes. Changes reach ${params.name}'s ${params.count} subscribers as soon as you save.`


/**
 * @param {{ name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tier_items_description_none = (params) => `Tick the films and courses ${params.name} includes. Changes reach its subscribers as soon as you save.`


/**
 * @param {{ price: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tier_items_price = (params) => `${params.price}/mo`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tier_items_no_subscribers = () => `No subscribers yet`


/**
 * @param {{ counts: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tier_items_includes = (params) => `Includes ${params.counts}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tier_items_search = () => `Search films and courses`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tier_items_search_clear = () => `Clear search`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tier_items_filter_label = () => `Filter`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tier_items_filter_all = () => `All`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tier_items_filter_included = () => `Included`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tier_items_filter_excluded = () => `Not included`


/**
 * @param {{ cheaper: NonNullable<unknown>, name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tier_items_filter_missing = (params) => `In ${params.cheaper}, not in ${params.name}`


/**
 * @param {{ count: NonNullable<unknown>, total: NonNullable<unknown>, name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tier_items_shown_in_one = (params) => `${params.count} of ${params.total} shown is in ${params.name}`


/**
 * @param {{ count: NonNullable<unknown>, total: NonNullable<unknown>, name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tier_items_shown_in_other = (params) => `${params.count} of ${params.total} shown are in ${params.name}`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tier_items_cant_tick = (params) => `${params.count} can't be ticked`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tier_items_tick_all = () => `Tick all shown`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tier_items_tick_all_count = (params) => `Tick all ${params.count} shown`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tier_items_untick_all = () => `Untick all shown`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tier_items_group_films = (params) => `Films · ${params.count}`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tier_items_group_courses = (params) => `Courses · ${params.count}`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tier_items_minutes = (params) => `${params.count} min`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tier_items_stages_one = () => `1 stage`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tier_items_stages_other = (params) => `${params.count} stages`


/**
 * @param {{ price: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tier_items_to_buy = (params) => `${params.price} to buy`


/**
 * @param {{ tiers: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tier_items_also_in = (params) => `Also in ${params.tiers}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tier_items_no_other = () => `In no other tier`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tier_items_ineligible_free = () => `Free · change its access to include it`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tier_items_ineligible_followers = () => `Followers only · change its access to include it`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tier_items_ineligible_team = () => `Team only · change its access to include it`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tier_items_tag_draft = () => `Draft`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tier_items_tag_added = () => `Added`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tier_items_tag_removed = () => `Removed`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tier_items_tag_closed = () => `Closed after save`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tier_items_changes_one = () => `1 change`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tier_items_changes_other = (params) => `${params.count} changes`


/**
 * @param {{ name: NonNullable<unknown>, counts: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tier_items_will_include = (params) => `${params.name} will include ${params.counts}.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tier_items_will_close_one = () => `1 film will be closed: no tier will include it.`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tier_items_will_close_other = (params) => `${params.count} films will be closed: no tier will include them.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tier_items_discard = () => `Discard`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tier_items_save = () => `Save changes`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tier_items_saving = () => `Saving…`


/**
 * @param {{ name: NonNullable<unknown>, counts: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tier_items_saved = (params) => `Saved. ${params.name} now includes ${params.counts}.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tier_items_closed_now_one = () => `1 film is now closed: no tier includes it.`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tier_items_closed_now_other = (params) => `${params.count} films are now closed: no tier includes them.`


/**
 * @param {{ name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tier_items_save_error = (params) => `We couldn't save the changes to ${params.name}. Nothing was changed.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tier_items_save_payouts = () => `Some of these items can't be added until their creator sets up payouts. Nothing was changed.`


/**
 * @param {{ max: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tier_items_too_many = (params) => `Save at most ${params.max} changes at a time.`


/**
 * @param {{ name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tier_items_save_partial_one = (params) => `Some of your changes to ${params.name} were saved, but 1 wasn't. Save again to finish.`


/**
 * @param {{ name: NonNullable<unknown>, count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tier_items_save_partial_other = (params) => `Some of your changes to ${params.name} were saved, but ${params.count} weren't. Save again to finish.`


/**
 * @param {{ name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tier_items_save_partial_payouts = (params) => `Some of your changes to ${params.name} were saved. The rest include items that can't be added until their creator sets up payouts.`


/**
 * @param {{ name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tier_items_save_partial_refused = (params) => `Some of your changes to ${params.name} were saved. The rest couldn't be, because some items can't be added to this plan any more.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tier_items_reread_failed = () => `Saved, but we couldn't reload the list, so it may be out of date.`


/**
 * @param {{ name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tier_items_load_failed = (params) => `We couldn't load what's in ${params.name}.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tier_items_tier_load_failed = () => `We couldn't load this tier.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tier_items_retry = () => `Retry`


/**
 * @param {{ search: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tier_items_no_results = (params) => `No films or courses match "${params.search}".`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tier_items_empty = () => `There are no films or courses a tier can include yet.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tier_items_empty_filter = () => `No films or courses match this filter.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tier_items_leave_title = () => `Leave without saving?`


/**
 * @param {{ name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tier_items_leave_body_one = (params) => `Your change to ${params.name} hasn't been saved. Leaving discards it.`


/**
 * @param {{ count: NonNullable<unknown>, name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tier_items_leave_body_other = (params) => `Your ${params.count} changes to ${params.name} haven't been saved. Leaving discards them.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tier_items_leave_confirm = () => `Leave and discard`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tier_items_leave_stay = () => `Keep editing`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tier_items_ineligible_note_one = () => `1 free, follower-only or team-only film isn't listed: a tier can only include subscriber and paid content.`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tier_items_ineligible_note_other = (params) => `${params.count} free, follower-only and team-only films aren't listed: a tier can only include subscriber and paid content.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_tier_items_ineligible_link = () => `Change a film's access in its editor.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const subscribers_meta_total = () => `Subscribers`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const subscribers_stat_active = () => `Active subscribers`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const subscribers_stat_mrr = () => `Monthly recurring revenue`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const subscribers_stat_average = () => `Average per subscriber`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const subscribers_filter_by_tier = () => `Filter by tier`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const subscribers_filter_all_tiers = () => `All tiers`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const subscribers_show_cancelled = () => `Show cancelled`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const subscribers_export_csv = () => `Export CSV`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const subscribers_col_subscriber = () => `Subscriber`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const subscribers_col_tier = () => `Tier`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const subscribers_col_status = () => `Status`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const subscribers_col_amount = () => `Amount`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const subscribers_col_renews = () => `Renews`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const subscribers_col_joined = () => `Joined`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const subscribers_status_active = () => `Active`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const subscribers_status_cancelling = () => `Cancelling`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const subscribers_status_past_due = () => `Past due`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const subscribers_status_cancelled = () => `Cancelled`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const subscribers_load_error = () => `We couldn't load your subscribers. Please try again.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const subscribers_live_loading = () => `Loading subscribers…`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const subscribers_live_error = () => `Subscribers couldn't be loaded.`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const subscribers_live_count = (params) => `${params.count} subscribers shown`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const subscribers_live_count_one = () => `1 subscriber shown`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const subscribers_empty_filtered_title = () => `No subscribers match those filters`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const subscribers_empty_filtered_description = () => `Clear the tier filter, or include cancelled subscribers, to see everyone again.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const subscribers_empty_filtered_cta = () => `Clear filters`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const subscribers_empty_title = () => `No subscribers yet`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const subscribers_empty_description = () => `Your tiers are live and ready to take payments. Anyone who subscribes will appear here with what they pay and when they renew.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const subscribers_empty_pending_setup_description = () => `Once the setup above is done, everyone who subscribes appears here with their tier, what they pay and when they renew.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const subscribers_empty_status_unknown_description = () => `Everyone who subscribes appears here with their tier, what they pay and when they renew.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const subscribers_empty_cta = () => `View your public pricing page`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const subscribers_pagination_label = () => `Subscriber pagination`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const subscribers_previous = () => `Previous`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const subscribers_next = () => `Next`


/**
 * @param {{ page: NonNullable<unknown>, total: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const subscribers_page_of = (params) => `Page ${params.page} of ${params.total}`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const subscribers_count = (params) => `${params.count} subscribers`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const subscribers_count_one = () => `1 subscriber`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_faq_add_item = () => `Add item`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_faq_add_first = () => `Add your first question`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_faq_empty_title = () => `No questions yet`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_faq_empty_description = () => `Answer the questions people ask before they buy, and they appear on your public pricing page in this order.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_faq_save_changes = () => `Save changes`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_faq_unsaved = () => `You have unsaved changes.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_faq_question = () => `Question`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_faq_answer = () => `Answer`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_faq_question_placeholder = () => `e.g. Can I cancel anytime?`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_faq_answer_placeholder = () => `Write a helpful answer…`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_faq_edit_title = () => `Edit question`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_faq_add_title = () => `Add question`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_faq_update = () => `Update`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_faq_add = () => `Add`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_faq_cancel = () => `Cancel`


/**
 * @param {{ question: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_faq_edit_aria = (params) => `Edit "${params.question}"`


/**
 * @param {{ question: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_faq_delete_aria = (params) => `Delete "${params.question}"`


/**
 * @param {{ question: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_faq_move_up_aria = (params) => `Move "${params.question}" up`


/**
 * @param {{ question: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_faq_move_down_aria = (params) => `Move "${params.question}" down`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_faq_delete_title = () => `Delete this question?`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_faq_delete_description = () => `It will be removed from your public pricing page when you save.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_faq_delete_confirm = () => `Delete`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_faq_load_error = () => `Could not load the pricing FAQ`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_faq_save_error = () => `Could not save the pricing FAQ`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_faq_saved = () => `Pricing FAQ saved`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_faq_view_public = () => `View pricing page`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_faq_count = (params) => `${params.count} questions`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_faq_count_one = () => `1 question`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_revshare_budget_title = () => `Team budget — subscription revenue`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_revshare_budget_lede = () => `How the subscription revenue left after Codex's fee is split between your creators and the organisation.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_revshare_creators_title = () => `Creators`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_revshare_default_split = () => `Where there is no agreement the org keeps 100% of post-platform revenue. Propose a split with any creator below to change that.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_revshare_group_attention = () => `Needs your attention`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_revshare_group_attention_lede = () => `These creators are waiting on you to accept, counter or decline.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_revshare_group_agreed = () => `With an agreement`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_revshare_group_waiting = () => `Waiting on the creator`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_revshare_group_none = () => `No agreement yet`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_revshare_count = (params) => `${params.count} creators`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_revshare_count_one = () => `1 creator`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_revshare_search = () => `Search creators`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_revshare_search_placeholder = () => `Search by name`


/**
 * @param {{ query: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_revshare_search_empty = (params) => `No creators match “${params.query}”.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_revshare_empty_team = () => `No team creators yet. Invite members from the team page to start a revenue-share agreement.`


/**
 * @param {{ cap: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_revshare_cap_warning = (params) => `Showing the first ${params.cap} team members. Pagination is on the roadmap — until then, propose agreements for other creators from the team page.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_revshare_active_title = () => `Active agreements`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_revshare_active_lede = () => `Terminate or review the full negotiation thread for each active agreement.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_revshare_view_thread = () => `View thread`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_revshare_terminate = () => `Terminate`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_revshare_terminate_title = () => `Terminate this agreement?`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_revshare_terminate_confirm = () => `The split stops applying to revenue earned from now on. Earnings already recorded are unaffected. You can propose a new split afterwards.`


/**
 * @param {{ name: NonNullable<unknown>, type: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_revshare_terminate_target = (params) => `${params.name} — ${params.type} revenue`


/**
 * @param {{ type: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_revshare_share_hint = (params) => `of post-platform ${params.type} revenue`


/**
 * @param {{ name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_revshare_negotiation_with = (params) => `Negotiation with ${params.name}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_revshare_thread_subscription = () => `Subscription agreement thread`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_revshare_thread_content = () => `Content-purchase agreement thread`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_revshare_you = () => `You`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_revshare_proposal_sent = () => `Proposal sent`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_revshare_amendment_sent = () => `Amendment sent`


/**
 * @param {{ name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_revshare_will_be_notified = (params) => `${params.name} will be notified.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_revshare_accepted = () => `Agreement accepted`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_revshare_accepted_detail = () => `The new agreement is now active.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_revshare_declined = () => `Proposal declined`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_revshare_declined_detail = () => `The creator will be notified.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_revshare_withdrawn = () => `Proposal withdrawn`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_revshare_terminated = () => `Agreement terminated`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_revshare_counter_sent = () => `Counter sent`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_revshare_accept_error = () => `Could not accept the proposal`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_revshare_decline_error = () => `Could not decline the proposal`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_revshare_withdraw_error = () => `Could not withdraw the proposal`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_revshare_terminate_error = () => `Could not terminate the agreement`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_revshare_unknown_error = () => `Unknown error`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_revshare_propose_prefix = () => `Propose a split on`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_revshare_type_subscription = () => `Subscription`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_revshare_type_content = () => `Content purchase`


/**
 * @param {{ type: NonNullable<unknown>, name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_revshare_propose_aria = (params) => `Propose a ${params.type} revenue split with ${params.name}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_revshare_readonly_note = () => `You can see every agreement and negotiation here. Only the owner can propose, change or end an agreement.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_revshare_group_attention_readonly = () => `Waiting on the owner`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_revshare_group_attention_readonly_lede = () => `These creators are waiting on the owner to accept, counter or decline.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_revshare_default_split_readonly = () => `Where there is no agreement the org keeps 100% of post-platform revenue.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_revshare_active_lede_readonly = () => `Review the full negotiation thread for each active agreement.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_revshare_proposals_load_failed = () => `We couldn't load your pending proposals.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_revshare_proposals_load_failed_again = () => `We still couldn't load your pending proposals.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_revshare_proposals_load_retry_ok = () => `Pending proposals loaded.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_revshare_team_load_failed = () => `We couldn't load your team.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_revshare_team_load_failed_again = () => `We still couldn't load your team.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const monetisation_revshare_team_load_retry_ok = () => `Team loaded.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const agreement_load_failed = () => `We couldn't load your agreements.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const agreement_load_failed_again = () => `We still couldn't load your agreements.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const agreement_load_retry_ok = () => `Agreements loaded.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const agreement_needs_creator_account = () => `Needs a creator account first`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const agreement_refused_owner = () => `The owner can't hold an agreement with their own organisation.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const agreement_refused_subscriber = () => `Subscribers can't hold a revenue-share agreement.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const agreement_refused_no_creator_account = () => `This member needs a creator account before they can hold an agreement.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const agreement_split_basis = () => `100% is what's left after Codex's fee.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const agreement_split_organisation = () => `Organisation`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const agreement_split_other_creators = (params) => `Other creators (${params.count})`


/**
 * @param {{ number: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const agreement_split_other_creator_numbered = (params) => `Other creator ${params.number}`


/**
 * @param {{ total: NonNullable<unknown>, over: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const agreement_split_over = (params) => `Shares add up to ${params.total} of what's left after Codex's fee, ${params.over} more than there is.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const agreement_split_over_amend = () => `Amend one or more agreements.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const agreement_thread_load_failed = () => `We couldn't load this negotiation.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const agreement_thread_load_failed_again = () => `We still couldn't load this negotiation.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const agreement_thread_load_retry_ok = () => `Negotiation loaded.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const agreement_detail_load_failed = () => `We couldn't load this agreement.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const agreement_detail_load_failed_again = () => `We still couldn't load this agreement.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const agreement_detail_load_retry_ok = () => `Agreement loaded.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const agreement_ended = () => `Ended`


/**
 * @param {{ date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const agreement_ended_on = (params) => `Ended on ${params.date}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const agreement_ended_note = () => `This agreement has ended, so its split no longer applies to new revenue. Earnings already recorded under it are unaffected.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const journey_hero_cta_default = () => `Get started`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const journey_hero_cta_enrolled = () => `Go to your dashboard`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const journey_hero_media_play = () => `Watch the film`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const journey_hero_media_play_aria = () => `Play the hero film`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const journey_reel_tag_default = () => `Preview`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const journey_invite_cta_default = () => `Join now`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const journey_map_practice_label = () => `Practice`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const journey_map_stat_stages = () => `stages`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const journey_map_stat_stages_one = () => `stage`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const journey_map_stat_practices = () => `practices`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const journey_map_stat_practices_one = () => `practice`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const journey_map_col_stage = () => `Stage`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const journey_map_col_includes = () => `Includes`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const journey_map_col_practices = () => `Practices`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const journey_map_locked_hint = () => `included with membership`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const journey_map_audio_label = () => `Audio`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const journey_map_written_label = () => `Reflection`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const journey_turn_panel_from = () => `Where you are`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const journey_turn_panel_to = () => `Where this goes`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const journey_turn_stages_label = () => `The stages of the shift`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const journey_turn_stages_label_descent = () => `The stages of the descent`


/**
 * @param {{ title: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const journey_feel_preview_label = (params) => `Free taste — ${params.title} preview`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const journey_feel_preview_play = () => `Play preview`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const journey_feel_preview_pause = () => `Pause preview`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const journey_feel_preview_mute = () => `Mute preview`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const journey_feel_preview_unmute = () => `Unmute preview`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const journey_invite_badge_recommended = () => `Recommended`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const journey_invite_compare_caption = () => `The ways in, compared`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const journey_invite_row_price = () => `Price`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const journey_invite_row_who = () => `Who it is for`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const journey_invite_row_includes = () => `Includes`


/**
 * @param {{ name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const journey_guide_portrait_alt = (params) => `Portrait of ${params.name}`


/**
 * @param {{ name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const journey_guide_play_clip = (params) => `Play the clip from ${params.name}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const journey_guide_play_clip_generic = () => `Play the guide clip`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const journey_intro_play = () => `Play the intro film`


/**
 * @param {{ duration: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const journey_intro_play_aria_labelled = (params) => `Play the intro film, ${params.duration}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const journey_intro_skeleton_label = () => `Loading the intro film`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const journey_reel_play_aria = () => `Play the practice preview`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_add_section = () => `Add a section`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_add_section_search_placeholder = () => `Search sections…`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_add_section_search = () => `Search sections`


/**
 * @param {{ query: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_add_section_no_match = (params) => `No sections match “${params.query}”.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_add_section_back = () => `Back to sections`


/**
 * @param {{ total: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_add_section_total = (params) => `Showing all ${params.total} section types`


/**
 * @param {{ count: NonNullable<unknown>, total: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_add_section_filtered = (params) => `Showing ${params.count} of ${params.total} section types`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_sections = () => `Sections`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_sections_add = () => `Add`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_sections_grip = () => `Drag to reorder`


/**
 * @param {{ section: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_section_move_up = (params) => `Move ${params.section} up`


/**
 * @param {{ section: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_section_move_down = (params) => `Move ${params.section} down`


/**
 * @param {{ section: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_section_hide = (params) => `Hide ${params.section}`


/**
 * @param {{ section: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_section_show = (params) => `Show ${params.section}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_section_hide_title = () => `Hide section`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_section_show_title = () => `Show section`


/**
 * @param {{ section: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_section_remove = (params) => `Remove ${params.section}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_section_remove_title = () => `Remove section`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_sections_empty = () => `No sections yet. Add one to begin building the page.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_axis_source_page = () => `page look`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_axis_source_default = () => `default`


/**
 * @param {{ source: NonNullable<unknown>, value: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_axis_desc_overridden = (params) => `Set on this section. The ${params.source} is ${params.value}.`


/**
 * @param {{ source: NonNullable<unknown>, value: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_axis_desc_inherited = (params) => `Inherited from the ${params.source} (${params.value}).`


/**
 * @param {{ source: NonNullable<unknown>, axis: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_axis_use_source_title = (params) => `Use the ${params.source} for ${params.axis}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_look_title = () => `Look`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_panel_page_level = () => `Page-level`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_look_note = () => `Every section inherits these settings. Any section can override them one at a time in its own Design group.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_look_this_page = () => `This page`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_look_custom = () => `Custom`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_look_inherits = () => `What a section inherits`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_look_default = () => `· default`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_look_overriding_one = () => `1 section sets its own values and will not follow a preset:`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_look_overriding = (params) => `${params.count} sections set their own values and will not follow a preset:`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_seo_title = () => `SEO & web address`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_seo_web_address = () => `Web address`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_seo_meta_title = () => `Meta title`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_seo_meta_title_hint = () => `Shown in search results & the browser tab. Unset → the page title.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_seo_meta_description = () => `Meta description`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_seo_meta_description_hint = () => `The sentence search results and share cards show. Unset → the course’s lede.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_seo_share_image = () => `Share image`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_brand_primary_colour = () => `Primary colour`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_brand_callout = () => `Every page inherits the org’s brand tokens. Overrides here affect`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_media_toast_cover_removed = () => `Cover removed`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_media_toast_cover_remove_failed = () => `Could not remove cover`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_media_title = () => `Media`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_media_cover_alt = () => `Journey cover`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_media_cover_none = () => `No cover`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_media_toast_cover_updated = () => `Cover updated`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_media_toast_cover_upload_failed = () => `Cover upload failed`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_media_remove = () => `Remove`


/**
 * @param {{ mb: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_media_formats = (params) => `JPG, PNG, WebP or GIF · up to ${params.mb}MB`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_seo_live_at = () => `This portal is live at`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_seo_rename_warn = () => `Saving the new address will 404 every link already shared to the old one.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_seo_social_preview = () => `Social preview`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_seo_social_preview_hint = () => `1200×630 · media library soon`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_brand_title = () => `Brand & theme`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_brand_sub = () => `Page-level · overrides the org brand`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_brand_override_primary = () => `Override primary colour`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_brand_only_this_page = () => `only this page`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_media_slot_hero = () => `Hero film`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_media_slot_hero_hint = () => `A clip the hero can play. With no hero image uploaded above, its still frame stands in as the hero image. Video only — an audio item has no frame.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_media_slot_intro = () => `Intro film`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_media_slot_intro_hint = () => `The short film the “intro” section plays.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_media_slot_reel = () => `Practice reel`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_media_slot_reel_hint = () => `The reel the “reel” section plays.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_media_slot_guide_portrait = () => `Guide portrait`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_media_slot_guide_portrait_hint = () => `The still shown beside the guide’s bio. Unset leaves the monogram. Video only — its frame is what shows.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_media_slot_guide_video = () => `Guide video`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_media_slot_guide_video_hint = () => `A talking-head clip for the guide section. Optional.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_media_slot_preview_only = () => `Visitors see a 30-second preview of this film, because it is part of a paid practice.`


/**
 * @param {{ title: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_media_slot_missing = (params) => `Media missing: ${params.title} was deleted. Choose another media item.`


/**
 * @param {{ slots: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_publish_media_missing_slots = (params) => `Settings → Media: ${params.slots}.`


/**
 * @param {{ slot: NonNullable<unknown>, title: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_publish_media_missing_slot_titled = (params) => `${params.slot} (${params.title})`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_media_cover = () => `Cover`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_media_cover_hint = () => `The image on this journey’s card. With no cover the card falls back to its typographic form — nothing breaks, it is just quieter.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_media_uploading = () => `Uploading…`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_media_replace = () => `Replace`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_media_upload = () => `Upload`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_media_slots_title = () => `Videos & portrait`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_media_slots_hint = () => `Picked from your media library, so they reuse the same transcoding as the rest of your content. Only ready items are offered — an item still transcoding has nothing to play yet. A slot that shows a still offers video only, because an audio item has no frame. Saved with the page.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_media_hero_image = () => `Hero image`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_media_hero_image_hint = () => `The still the hero paints, edge to edge. Unset → the hero film’s frame stands in, and with neither the hero draws its own gradient.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_media_hero_image_alt = () => `Journey hero image`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_media_hero_image_none = () => `No hero image`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_media_toast_hero_image_updated = () => `Hero image updated`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_media_toast_hero_image_upload_failed = () => `Hero image upload failed`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_media_toast_hero_image_removed = () => `Hero image removed — the hero film’s frame stands in`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_media_toast_hero_image_remove_failed = () => `Could not remove the hero image`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_media_signature_image = () => `Signature image`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_media_signature_image_hint = () => `The mark the guide’s letter signs off with — a scan or photo of ink, painted small. Unset → the letter signs off with the typeset name alone. Use a PNG on transparency; a JPEG carries none, so it arrives as ink on a white rectangle.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_media_signature_image_alt = () => `Guide signature`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_media_signature_image_none = () => `No signature image`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_media_toast_signature_image_updated = () => `Signature updated`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_media_toast_signature_image_upload_failed = () => `Signature upload failed`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_media_toast_signature_image_removed = () => `Signature removed — the letter signs off with the typeset name`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_media_toast_signature_image_remove_failed = () => `Could not remove the signature`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_pricing_problem_monthly_required = () => `Set a monthly price for the course subscription.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_pricing_problem_annual_required = () => `Set an annual price for the course subscription.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_pricing_problem_monthly_min = () => `The monthly price must be at least £1.00.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_pricing_problem_annual_min = () => `The annual price must be at least £1.00.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_pricing_problem_annual_cap = () => `The annual price must be no more than 12× the monthly price.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_pricing_problem_oneoff_required = () => `Set a price for the one-off purchase.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_pricing_problem_oneoff_min = () => `The one-off price must be at least £1.00.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_pricing_title = () => `Access & pricing`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_pricing_sub = () => `The journey’s offer · one source of truth`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_pricing_callout_before = () => `This is the`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_pricing_callout_offer = () => `journey’s offer`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_pricing_callout_after = () => `— set once here, shown on the sales page and honoured wherever the course appears.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_pricing_loading = () => `Reading this journey’s current pricing…`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_pricing_ways_in = () => `Ways in · turn on any combination`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_pricing_tiers = () => `Membership tiers`


/**
 * @param {{ count: NonNullable<unknown>, total: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_pricing_tiers_count = (params) => `${params.count} of ${params.total} include this journey`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_pricing_tiers_pick = () => `pick which tiers include this journey`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_pricing_included = () => `included`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_pricing_tiers_course_only = () => `Only a course journey can be included in a membership tier.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_pricing_no_course = () => `Pricing is read from the course this portal sells, and no course is attached to it yet — so nothing on this panel can be changed.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_pricing_tiers_none = () => `This space has no membership tiers yet — create one in Studio → Monetisation, then choose it here.`


/**
 * @param {{ price: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_pricing_tier_price = (params) => `£${params.price}/mo`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_pricing_subscription_toggle = () => `Toggle course subscription`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_pricing_subscription = () => `Course subscription`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_pricing_subscription_note = () => `a gentler monthly entry`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_pricing_subscription_course_only = () => `Only a course journey can be sold as a subscription.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_pricing_monthly = () => `Monthly`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_pricing_monthly_aria = () => `Monthly course subscription price in pounds`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_pricing_annual = () => `Annual`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_pricing_annual_aria = () => `Annual course subscription price in pounds`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_pricing_stripe_note = () => `Both prices are needed — Stripe bills against a monthly and an annual price. A subscription pays out to this space, so it needs a`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_pricing_payout_link = () => `connected payout account`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_pricing_oneoff_toggle = () => `Toggle one-off purchase`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_pricing_oneoff = () => `One-off purchase`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_pricing_oneoff_note = () => `buy outright`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_pricing_oneoff_aria = () => `One-off purchase price in pounds`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_pricing_oneoff_course_only = () => `Only a course journey can be sold as a one-off purchase.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_pricing_membership_word = () => `Membership`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_pricing_membership_note = () => `can include other journeys and films too — the buyer should feel it’s more than this one course.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_pricing_save_note_before = () => `Pricing saves with the page’s`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_save = () => `Save`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_pricing_save_note_after = () => `The tier and subscription choices become real access rules, and the one-off price becomes the course’s real price — so the checkout can take all three.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_array_item = () => `item`


/**
 * @param {{ noun: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_array_empty = (params) => `No ${params.noun}s yet.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_array_choose = () => `Choose…`


/**
 * @param {{ field: NonNullable<unknown>, noun: NonNullable<unknown>, index: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_array_row_label = (params) => `${params.field} — ${params.noun} ${params.index}`


/**
 * @param {{ noun: NonNullable<unknown>, index: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_array_row_actions = (params) => `${params.noun} ${params.index} actions`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_move_up = () => `Move up`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_move_down = () => `Move down`


/**
 * @param {{ noun: NonNullable<unknown>, index: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_array_remove_row = (params) => `Remove ${params.noun} ${params.index}`


/**
 * @param {{ noun: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_array_add = (params) => `Add ${params.noun}`


/**
 * @param {{ cap: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_array_cap = (params) => `${params.cap} is the most this layout holds.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_device_desktop = () => `Desktop`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_device_tablet = () => `Tablet`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_device_mobile = () => `Mobile`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_canvas_rail_show = () => `Show the sections panel`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_canvas_rail_collapse = () => `Collapse the sections panel`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_canvas_live = () => `Live`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_canvas_hint = () => `Click a block to edit · type directly into text`


/**
 * @param {{ section: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_canvas_section = (params) => `${params.section} section`


/**
 * @param {{ section: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_canvas_block_actions = (params) => `${params.section} actions`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_inspector_duplicate = () => `Duplicate`


/**
 * @param {{ section: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_canvas_duplicate = (params) => `Duplicate ${params.section}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_canvas_add_after_title = () => `Add a section after this`


/**
 * @param {{ section: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_canvas_add_after = (params) => `Add a section after ${params.section}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_inspector_delete = () => `Delete`


/**
 * @param {{ section: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_canvas_delete = (params) => `Delete ${params.section}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_canvas_empty = () => `No visible sections. Enable one in the rail, or add a section.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_canvas_close_picker = () => `Close add-section picker`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_inspector_reset_title = () => `Reset this section to its saved values`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_inspector_reset = () => `Reset`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_inspector_layout = () => `Layout · options`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_inspector_design = () => `Design`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_inspector_design_count = (params) => `· ${params.count} set here`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_inspector_design_hint = () => `Inherited from the page's look unless you change it here.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_inspector_content = () => `Content`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_inspector_hide = () => `Hide`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_inspector_show = () => `Show`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_mode_design = () => `Design`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_mode_pricing = () => `Pricing`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_mode_brand = () => `Brand`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_mode_seo = () => `SEO`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_status_draft = () => `Draft`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_status_published = () => `Published`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_status_archived = () => `Archived`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_toast_draft_loading = () => `The page draft is still loading — try again in a moment`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_toast_saved = () => `Page saved`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_toast_need_slug = () => `Give the page a slug and save it before viewing live`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_toast_published = () => `Page published`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_confirm_archive = () => `Archive this portal? It stops appearing on your site once you save.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_toast_ctas_inert = () => `The sales page’s buttons are inert while you edit. Use View live to open the real page.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_publish_blocked_empty = () => `Nothing to publish yet — this page has no sections, so a visitor would arrive at an empty page. Add a section first.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_publish_blocked_two_heroes = () => `Two heroes — a page opens once, and two full-height stages before any content read as a mistake. Delete or turn off one of them.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_publish_blocked_no_cta = () => `Nowhere to press — with no hero and no invite, a visitor who wants in has no way to buy. Add one of them before publishing.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_publish_blocked_generic = () => `This page’s shape is not publishable yet. Open the sections rail and check the page reads top to bottom.`


/**
 * @param {{ sections: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_confirm_seed_copy = (params) => `These sections still hold the example words they came with: ${params.sections}. They publish exactly as written. Publish anyway?`


/**
 * @param {{ section: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_confirm_seed_copy_one = (params) => `${params.section} still holds the example words it came with. They publish exactly as written. Publish anyway?`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_media_loading = () => `Reading the media attached to this journey…`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_title = () => `Page builder`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_all_portals = () => `All portals`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_doc_kind = () => `Journey`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_page_title_label = () => `Page title`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_artifacts_label = () => `Journey artifacts`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_artifact_curriculum = () => `Curriculum`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_artifact_insights = () => `Insights`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_artifact_sales_page = () => `Sales page`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_device_label = () => `Device`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_history_label = () => `History`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_undo_title = () => `Undo (⌘Z)`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_undo = () => `Undo`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_redo_title = () => `Redo (⌘⇧Z)`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_redo = () => `Redo`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_full_width_title = () => `Hide the editor rails (still the editable canvas, not the animated page)`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_editing = () => `Editing`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_full_width = () => `Full width`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_view_live_title = () => `Open the real sales page in a new tab — full animations, saves first`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_view_live = () => `View live ↗`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_saving = () => `Saving…`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_publishing = () => `Publishing…`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_publish = () => `Publish`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_mode_label = () => `Builder mode`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_inspector_empty = () => `Select a section to edit its content and layout.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_error_title = () => `This page would not open`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_error_retry = () => `Try again`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_missing_title = () => `No portal page with that id`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_missing_body = () => `This URL takes the PORTAL page id, not the course id. Open the portal from All portals and use “Edit page”.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_builder_loading = () => `Loading page…`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_journey_new_type_course = () => `Course`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_journey_new_type_course_hint = () => `A guided journey with stages, practices and a sales page.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_journey_new_type_landing = () => `Landing page`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_journey_new_type_landing_hint = () => `A standalone marketing page with no curriculum.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_journey_new_toast_created = () => `Journey created`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_journey_new_toast_failed = () => `Failed to create journey`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_journey_new_title = () => `New portal`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_journey_new_breadcrumb = () => `Breadcrumb`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_journey_new_portals = () => `Portals`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_journey_new_crumb = () => `New`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_journey_new_heading = () => `Create a portal`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_journey_new_title_label = () => `Title`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_journey_new_title_placeholder = () => `e.g. Stillness — a 6-week descent`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_journey_new_type_label = () => `Type`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_journey_new_cancel = () => `Cancel`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_journey_new_submitting = () => `Creating…`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_journey_new_submit = () => `Create & continue`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const legal_terms_title = () => `Terms of Service`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const legal_terms_lead = () => `The terms that will govern your use of Codex.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const legal_privacy_title = () => `Privacy Policy`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const legal_privacy_lead = () => `How Codex collects, uses and protects your personal data.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const legal_placeholder_heading = () => `Not yet published`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const legal_placeholder_body = () => `This page is a placeholder. The final wording is still being prepared and will be published here before it takes effect. Nothing on this page is binding in the meantime.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const legal_placeholder_contact = () => `If you need this information before then, please get in touch with us directly.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const legal_back_home = () => `Back to home`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_title = () => `Page editor`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_status_label = () => `Page status`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_status_live = () => `Live`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_status_live_changes = () => `Live — unpublished changes`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_saved = () => `Saved`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_save_failed = () => `Couldn’t save`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_save_retry = () => `Retry`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_preview = () => `Preview`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_preview_title = () => `Open the public page in a new tab`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_preview_live_note = () => `The preview shows the live page. Publish your changes to see them there.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_preview_blocked = () => `Your browser blocked the preview tab. Allow pop-ups for this site, then try Preview again.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_need_slug = () => `Give the page a web address in Settings first.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_publish_changes = () => `Publish changes`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_published = () => `Published`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_unpublishing = () => `Unpublishing…`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_more = () => `More page actions`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_unpublish = () => `Unpublish`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_unpublish_title = () => `Unpublish this page?`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_unpublish_body = () => `Visitors won’t be able to see it until you publish it again. Your edits stay here as a draft.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_cancel = () => `Cancel`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_toast_changes_published = () => `Changes published`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_toast_unpublished = () => `Page unpublished — it’s a draft again`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_toast_save_failed = () => `Couldn’t save your changes`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_publish_blocked = () => `This page can’t be published yet`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_confirm_leave = () => `You have unpublished changes. Leave without publishing them?`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_toast_links_inert = () => `Buttons on the page don’t navigate while you edit. Use Preview to try them.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_recovery_restored = () => `Restored your unsaved changes`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_recovery_discarded = () => `Unsaved changes from an earlier session weren’t restored because the page has changed since.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_brand_recovery_restored = () => `Restored your unsaved brand changes`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_brand_recovery_discarded = () => `Unsaved changes from an earlier session weren’t restored because your brand has changed since.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_stale_banner = () => `This page was saved in another tab or on another device. Reload to keep editing.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_stale_reload = () => `Reload`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_closed_unsaved = () => `The editor closed before your change was saved. Open the page again to check it.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_context_failed = () => `Some of this page’s course details couldn’t be loaded, so the preview may be missing parts.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_context_retry = () => `Retry`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_tabs_label = () => `Editor panels`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_tab_page = () => `Page`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_tab_style = () => `Style`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_tab_offer = () => `Offer`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_tab_settings = () => `Settings`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_panel_hide = () => `Hide panel`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_panel_show = () => `Show panel`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_outline_label = () => `Page sections`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_outline_hidden = () => `Hidden`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_outline_hint = () => `Arrow keys move between sections. Hold Alt (Option) with an arrow key to move the selected section.`


/**
 * @param {{ section: NonNullable<unknown>, position: NonNullable<unknown>, total: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_outline_moved = (params) => `${params.section} moved to position ${params.position} of ${params.total}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_canvas_label = () => `Page canvas`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_theme_label = () => `Preview theme`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_theme_light = () => `Light`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_theme_dark = () => `Dark`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_inspector_show = () => `Show inspector`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_inspector_hide = () => `Hide inspector`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_insert_top = () => `Add a section at the top`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_all_hidden = () => `Every section is hidden. Show one from the list to see it here.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_empty_title = () => `Start your page`


/**
 * @param {{ style: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_empty_body = (params) => `Choose how your page begins. Every section takes the ${params.style} style, and you can change, move or remove any of them afterwards.`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_empty_sections = (params) => `${params.count} sections`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_empty_own = () => `Or build it yourself, one section at a time.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_empty_hero = () => `Add a hero`


/**
 * @param {{ section: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_deleted = (params) => `${params.section} deleted`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_undo_delete = () => `Undo`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_dismiss = () => `Dismiss`


/**
 * @param {{ section: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_picker_after = (params) => `It will go after ${params.section}.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_picker_top = () => `It will go at the top of the page.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_picker_at_max = () => `Already on this page`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_inspector_label = () => `Inspector`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_inspector_close = () => `Close inspector`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_inspector_page_title = () => `This page`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_inspector_page_body = () => `Click any section on the page, or in the list, to change its layout, colour and words.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_style_title = () => `Style`


/**
 * @param {{ style: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_style_current = (params) => `This page uses the ${params.style} style.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_style_body = () => `Pick how the whole page looks. Every section follows the Style unless you have chosen something else for it.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_change_style = () => `Change style`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_section_name = () => `Name in the list`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_section_name_hint = () => `Only you see this name. Leave it empty to use the section type.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_section_hidden = () => `This section is hidden. It is not on your page until you show it again.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_section_hide = () => `Hide`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_section_show = () => `Show`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_layout_title = () => `Layout`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_default_short = () => `Style default`


/**
 * @param {{ name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_with_default = (params) => `${params.name} (the Style’s default)`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_layout_repeat = () => `Your What’s inside section already shows these practices as cards. Most pages need only one of the two.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_colour_title = () => `Colour`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_colour_reset = () => `Use the Style’s default`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_scheme_base = () => `Page`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_scheme_soft = () => `Tint`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_scheme_contrast = () => `Contrast`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_scheme_brand = () => `Brand`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_scheme_accent = () => `Second`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_scheme_atmosphere = () => `Moving`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_scheme_atmosphere_hint = () => `Your organisation’s moving background, set in Brand. Without one, a soft glow of your colours.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_scheme_atmosphere_none = () => `No moving background yet, so a soft glow of your colours stands in.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_scheme_atmosphere_add = () => `Add one in Brand`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_scheme_atmosphere_ask = () => `An admin can add one in Brand.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_spacing_title = () => `Spacing`


/**
 * @param {{ size: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_spacing_default = (params) => `${params.size} is the default for this layout.`


/**
 * @param {{ size: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_spacing_from_page = (params) => `${params.size}, from the page.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_spacing_reset = () => `Use the default spacing`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_background_title = () => `Background image`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_background_hint = () => `Fills the section behind your words, darkened so they stay easy to read. It takes the place of the section’s colour.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_content_title = () => `Content`


/**
 * @param {{ count: NonNullable<unknown>, max: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_char_count = (params) => `${params.count} / ${params.max}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_url_unsafe = () => `This link can’t be used on your page. Start it with https://, mailto: or # for a section on this page.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_url_incomplete = () => `Start with https:// for another website, or # for a section on this page, like #pricing.`


/**
 * @param {{ field: NonNullable<unknown>, position: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_row_label = (params) => `${params.field}, item ${params.position}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_row_add = () => `Add another`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_row_leads = () => `Leads`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_row_leads_label = () => `, leads in this layout`


/**
 * @param {{ item: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_row_move = (params) => `Move ${params.item}`


/**
 * @param {{ item: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_row_remove = (params) => `Remove ${params.item}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_row_hint = () => `Drag to reorder, or press the up and down arrow keys.`


/**
 * @param {{ item: NonNullable<unknown>, position: NonNullable<unknown>, total: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_row_moved = (params) => `${params.item} moved to position ${params.position} of ${params.total}`


/**
 * @param {{ item: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_row_removed = (params) => `Removed ${params.item}`


/**
 * @param {{ max: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_rows_full = (params) => `That’s the most this section shows (${params.max}).`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_included_title = () => `What’s included`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_included_show = () => `Show this list`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_included_elsewhere = () => `Shown beside your price when there is one way to join.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_included_live = () => `Live`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_included_rewritten = () => `Rewritten`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_included_own = () => `Your line`


/**
 * @param {{ fact: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_included_source_live = (params) => `From the course: ${params.fact}`


/**
 * @param {{ fact: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_included_source_rewritten = (params) => `Your words for the ${params.fact}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_included_source_own = () => `Not from the course`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_included_fact_stages = () => `stages`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_included_fact_practices = () => `practices`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_included_fact_length = () => `video and audio length`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_included_fact_mix = () => `content mix`


/**
 * @param {{ line: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_included_course_says = (params) => `The course says “${params.line}”.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_included_relive = () => `Use the course’s words`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_included_waiting = () => `Not shown until the course has a practice.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_included_waiting_length = () => `Shown when the course has video or audio and every one has a length.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_included_placeholder = () => `Your line, for example Printable workbook`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_included_add = () => `Add a line`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_included_note = () => `Counts on live lines follow the curriculum. A rewritten line keeps your words.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_included_reset = () => `Reset to the course’s lines`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_included_off = () => `No list: the card stands alone.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_media_shared = () => `The same image or clip is used everywhere this journey shows it. You can also change it under Settings.`


/**
 * @param {{ section: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_gallery_add = (params) => `Add ${params.section}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_style_in_use = () => `In use`


/**
 * @param {{ style: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_dials_title = (params) => `Adjust ${params.style}`


/**
 * @param {{ style: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_dials_body = (params) => `Each one moves a step either side of ${params.style}’s own. ${params.style}’s is where a page starts, and where each one goes back to.`


/**
 * @param {{ style: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_dial_own = (params) => `${params.style}’s`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_dial_own_hidden = () => `, the Style’s own`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_dial_own_size_hidden = () => `, their own size`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_dial_colour = () => `Colour`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_dial_colour_muted = () => `Less colour`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_dial_colour_vivid = () => `More colour`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_dial_colour_muted_note = () => `Every coloured band takes a soft tint of your brand.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_dial_colour_vivid_note = () => `Every soft tint takes your brand colour, unless it would touch another band.`


/**
 * @param {{ style: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_dial_colour_own_note = (params) => `${params.style}’s own bands.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_dial_colour_after = () => `A colour you chose for a section stays as you chose it.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_dial_corners = () => `Corners`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_dial_corners_brand = () => `Your brand’s`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_dial_corners_rounder = () => `Rounder`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_dial_corners_brand_note = () => `Cards, pictures and buttons take your organisation’s own corners.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_dial_corners_rounder_note = () => `Softer cards and pictures, and pill buttons if your brand is rounded at all.`


/**
 * @param {{ style: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_dial_corners_own_note = (params) => `${params.style}’s own corners.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_dial_spacing = () => `Spacing`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_dial_spacing_compact = () => `Small`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_dial_spacing_spacious = () => `Large`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_dial_spacing_compact_note = () => `Every section without spacing of its own sits closer.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_dial_spacing_spacious_note = () => `Every section without spacing of its own gets more room.`


/**
 * @param {{ style: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_dial_spacing_own_note = (params) => `${params.style}’s own rhythm.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_dial_spacing_after = () => `A section you gave its own spacing keeps it.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_dial_headlines = () => `Headlines`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_dial_headlines_style = () => `Style`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_dial_headlines_size = () => `Size`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_dial_drama_calmer = () => `Calmer`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_dial_drama_louder = () => `Louder`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_dial_drama_calmer_note = () => `Every headline a step smaller.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_dial_drama_louder_note = () => `Section headings a step larger, as far as each one’s longest word fits. The opening headline is already as large as it fits.`


/**
 * @param {{ voice: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_dial_drama_own_note = (params) => `${params.voice}’s own sizes.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_dial_motion = () => `Motion`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_dial_motion_still = () => `Still`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_dial_motion_gentle = () => `Gentle`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_dial_motion_still_note = () => `Nothing moves.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_dial_motion_gentle_note = () => `Things appear as visitors reach them. Nothing follows the scroll.`


/**
 * @param {{ style: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_dial_motion_own_note = (params) => `${params.style}’s own motion, all of it.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_dial_motion_after = () => `Visitors who ask their device for less motion always get Still.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_dial_motion_canvas = () => `The canvas holds still while you edit.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_dial_motion_shows = () => `shows the motion.`


/**
 * @param {{ step: NonNullable<unknown>, style: NonNullable<unknown>, why: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_dial_none_one = (params) => `“${params.step}” changes nothing in ${params.style}: ${params.why}`


/**
 * @param {{ style: NonNullable<unknown>, why: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_dial_none_both = (params) => `Neither step changes anything in ${params.style}: ${params.why}`


/**
 * @param {{ style: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_dial_none_no_tints = (params) => `${params.style} has no soft tints.`


/**
 * @param {{ style: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_dial_none_no_coloured_bands = (params) => `${params.style} has no coloured bands to bring down.`


/**
 * @param {{ style: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_dial_none_no_bands = (params) => `${params.style} draws no colour bands.`


/**
 * @param {{ style: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_dial_none_own_rounder = (params) => `these are ${params.style}’s own corners.`


/**
 * @param {{ style: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_dial_none_own_brand = (params) => `${params.style} already draws your brand’s own corners.`


/**
 * @param {{ style: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_facet_own = (params) => `${params.style}’s own`


/**
 * @param {{ voice: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_facet_voice = (params) => `${params.voice}’s`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_facet_own_hidden = () => `, the Style’s default`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_facet_bold = () => `The largest and tightest.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_facet_poster = () => `Capitals, tight and crowding.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_facet_soft = () => `Easy, open leading.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_facet_quiet = () => `Light, with room to breathe.`


/**
 * @param {{ style: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_facet_none = (params) => `${params.style} keeps its own headlines: its marks are measured against them.`


/**
 * @param {{ style: NonNullable<unknown>, voice: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_facet_dropped = (params) => `${params.style} keeps its own headlines, so ${params.voice}’s headlines came off this page. Undo puts them back.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_world_heading = () => `Its world`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_cover_lettered = () => `My cover has its own lettering`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_cover_lettered_hint = () => `Turn this on when your cover has words on it, like a title or a name. Then the page shows the cover whole instead of filling the screen with it, and its title stands below the cover.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_world_lede = () => `The moving light behind this portal: its page, its cards and Your portal. Each world is ready-made, drawn in your cover’s colours and moved by your stages.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_world_colours = () => `Its colours, from its cover`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_world_pick = () => `Pick its world`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_world_mist = () => `Mist`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_world_mist_line = () => `A soft drifting light, the gentlest; any cover suits it.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_world_depths = () => `Depths`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_world_depths_line = () => `Smoke falling through still water, lit from above; the light narrows as you go down.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_world_water = () => `Water`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_world_water_line = () => `Light folded by a moving surface; it slows and dims deeper in.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_world_night = () => `Night`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_world_night_line = () => `A night sky with a moon whose phase follows your path, new to full and back.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_world_default = () => `Nothing picked: this one`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_world_default_note = () => `Nothing picked: a portal starts in Mist, in its cover’s colours, until you pick another.`


/**
 * @param {{ numeral: NonNullable<unknown>, count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_world_stage = (params) => `Stage ${params.numeral} of ${params.count}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_world_stage_earlier = () => `An earlier stage`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_world_stage_later = () => `A later stage`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_world_stages_note = () => `Each stage goes deeper than the last, the darkest is the one before the end, and the last is a dawn.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const portals_page_title = () => `Portals`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const portals_page_line = (params) => `${params.count} portals.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const portals_page_line_one = () => `1 portal.`


/**
 * @param {{ count: NonNullable<unknown>, open: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const portals_page_line_open = (params) => `${params.count} portals, ${params.open} open to you.`


/**
 * @param {{ open: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const portals_page_line_one_open = (params) => `1 portal, ${params.open} open to you.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const portals_page_filters = () => `Filters`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const portals_page_open = () => `Open to me`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const portals_page_members = () => `For members`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const portals_page_buy = () => `To buy`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const portals_page_more = () => `More portals`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const portals_page_all = () => `All portals`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const portals_page_results = (params) => `${params.count} results in Portals`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const portals_page_results_one = () => `1 result in Portals`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const portals_page_nothing = () => `Nothing matches. Try fewer filters.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const portals_page_clear = () => `Clear the filters`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const portals_page_none = () => `No portals here yet.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const portals_page_failed = () => `The portals did not load. Refresh the page to try again.`


/**
 * @param {{ title: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const portals_page_next = (params) => `Next: ${params.title}`


/**
 * @param {{ style: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_dials_reset = (params) => `Use ${params.style}’s own for all of these`


/**
 * @param {{ style: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_dials_reset_done = (params) => `Back to ${params.style}’s own.`


/**
 * @param {{ list: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_page_adjusted = (params) => `Adjusted: ${params.list}.`


/**
 * @param {{ style: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_page_not_adjusted = (params) => `Not adjusted: ${params.style}’s own throughout.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_adjusted_colour_muted = () => `Less colour`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_adjusted_colour_vivid = () => `More colour`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_adjusted_corners_brand = () => `Your brand’s corners`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_adjusted_corners_rounder = () => `Rounder corners`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_adjusted_spacing_compact = () => `Small spacing`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_adjusted_spacing_spacious = () => `Large spacing`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_adjusted_drama_calmer = () => `Calmer headlines`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_adjusted_drama_louder = () => `Louder headlines`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_adjusted_motion_still = () => `Still`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_adjusted_motion_gentle = () => `Gentle motion`


/**
 * @param {{ voice: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_adjusted_facet = (params) => `${params.voice}’s headlines`


/**
 * @param {{ heading: NonNullable<unknown>, body: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_style_fonts = (params) => `This Style suggests ${params.heading} and ${params.body}.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_style_fonts_use = () => `Use these fonts`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_style_fonts_keep = () => `Keep my fonts`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_brand_title = () => `Page brand`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_brand_body = () => `Colours and fonts for this page only. Anything you don’t change follows your organisation’s brand.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_brand_primary = () => `Brand colour`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_brand_secondary = () => `Second colour`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_brand_heading_font = () => `Heading font`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_brand_body_font = () => `Body font`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_brand_inherited = () => `From your organisation’s brand`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_brand_overridden = () => `This page only`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_brand_reset = () => `Use organisation brand`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_brand_change = () => `Change`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_brand_close = () => `Done`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_image_upload = () => `Upload image`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_image_replace = () => `Replace`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_image_uploading = () => `Uploading…`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_image_remove = () => `Remove`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_image_empty = () => `No image yet`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_image_added = () => `Image added`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_image_broken = () => `This image could not be loaded. Replace it.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_image_uploaded = () => `Image uploaded.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_image_failed = () => `The image could not be uploaded. Please try again.`


/**
 * @param {{ mb: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_image_formats = (params) => `JPG, PNG, WebP or GIF, up to ${params.mb}MB. SVG and other files are not accepted.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_image_alt_label = () => `Alt text`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_image_alt_hint = () => `Describe the image for people who can’t see it.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_image_alt_missing = () => `Without a description, screen readers skip this image.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_image_decorative = () => `Decorative — no description needed`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_focus_label = () => `Focal point`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_focus_hint = () => `Tap the part of the picture that must stay in view. Arrow keys move it; hold Shift to move further.`


/**
 * @param {{ x: NonNullable<unknown>, y: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_focus_readout = (params) => `Point at ${params.x}% across, ${params.y}% down`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_focus_centre = () => `Use the centre`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_focus_inactive = () => `The focal point only matters at full width, where the picture is cropped to fit the screen.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_focus_crop_wide = () => `Wide screen`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_focus_crop_tablet = () => `Tablet`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_focus_crop_phone = () => `Phone`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_focus_still_title = () => `Picture crop`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_focus_still_saved = () => `Saved on this page. Another page using this still sets its own.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_focus_still_inactive = () => `This layout shows the picture whole, so it needs no focal point.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_button_action_join = () => `Join, with the page’s own price`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_button_action_section = () => `Go to a section on this page`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_button_action_preview = () => `Play the preview film`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_button_action_link = () => `Open another website`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_button_action_join_hint = () => `The page’s own price and checkout, exactly as the closing ask shows them.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_button_action_preview_missing = () => `To play a preview film, add one in the Media tab first.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_button_section_label = () => `Section`


/**
 * @param {{ section: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_button_section_hidden = (params) => `${params.section} (hidden)`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_button_section_none = () => `There is no other section on this page to go to yet.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_offer_pick = () => `Choose an option`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_offer_none = () => `Set up a way in on your Offer tab first: its options appear here.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_offer_gone = () => `No longer one of your options`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_offer_loading = () => `Loading your options…`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_offer_unread = () => `Your options could not be loaded just now, so none can be chosen here. Nothing set here has changed.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_button_link_label = () => `Web address`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_button_link_hint = () => `Opens in a new tab, away from your page.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_button_link_invalid = () => `Use a full web address that starts with https://`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_colour_matches_above = () => `Matches the section above`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_colour_matches_below = () => `Matches the section below`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_colour_own = () => `This section’s own colour, set apart from the sections around it.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_break_colour = () => `A pause has no colour of its own: it takes the colour of the section above.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_break_ground_change = () => `The colour change already makes a pause here. This one makes the section above run a step longer.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_break_twice = () => `Two pauses in a row add up. One set to Large may read better.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_page_editor_heading_fallback = () => `A heading reads best right above the section it introduces. Here it joins the section above.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const ownership_title = () => `Ownership`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const ownership_description = () => `The owner receives the organisation's share of every sale and is the only person who can transfer the organisation.`


/**
 * @param {{ name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const ownership_owner_you = (params) => `${params.name} (you)`


/**
 * @param {{ date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const ownership_owner_since = (params) => `Owner since ${params.date}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const ownership_payouts_ready = () => `Payouts set up`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const ownership_payouts_not_ready = () => `Payouts not set up`


/**
 * @param {{ orgName: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const ownership_leave_hint = (params) => `To leave ${params.orgName} you first need to transfer ownership to an admin or creator.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const ownership_transfer_cta = () => `Transfer ownership…`


/**
 * @param {{ name: NonNullable<unknown>, date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const ownership_offer_pending = (params) => `Ownership offered to ${params.name} on ${params.date}.`


/**
 * @param {{ name: NonNullable<unknown>, date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const ownership_offer_waiting = (params) => `Waiting for ${params.name} to accept. The offer expires on ${params.date}.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const ownership_offer_cancel = () => `Cancel offer`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const ownership_offer_cancelled = () => `Offer cancelled. Ownership is unchanged.`


/**
 * @param {{ name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const ownership_offer_sent = (params) => `Offer sent to ${params.name}.`


/**
 * @param {{ name: NonNullable<unknown>, date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const ownership_outcome_declined = (params) => `${params.name} declined your offer on ${params.date}.`


/**
 * @param {{ name: NonNullable<unknown>, date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const ownership_outcome_expired = (params) => `Your offer to ${params.name} expired on ${params.date}. You can send a new one.`


/**
 * @param {{ name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const ownership_outcome_ineligible = (params) => `Your offer was withdrawn because ${params.name} is no longer an admin or creator.`


/**
 * @param {{ role: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const ownership_readonly = (params) => `Only the owner can transfer the organisation. Your role is ${params.role}.`


/**
 * @param {{ orgName: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const ownership_accepted = (params) => `You're now the owner of ${params.orgName}.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const ownership_payouts_prompt_title = () => `Set up payouts to receive the organisation's money`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const ownership_payouts_prompt_body = () => `Sales are already being credited to you and are held until your payouts are ready.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const ownership_payouts_prompt_cta = () => `Set up payouts`


/**
 * @param {{ orgName: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const ownership_choose_title = (params) => `Transfer ownership of ${params.orgName}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const ownership_choose_description = () => `Choose an admin or creator. They'll need to accept.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const ownership_choose_legend = () => `Who to offer ownership to`


/**
 * @param {{ role: NonNullable<unknown>, date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const ownership_choose_meta = (params) => `${params.role} · joined ${params.date}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const ownership_choose_note = () => `Subscribers and members can't be offered ownership. To offer it to them, make them an admin or creator first on the Team page.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const ownership_choose_continue = () => `Continue`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const ownership_choose_empty_title = () => `There's no one to offer it to yet.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const ownership_choose_empty_body = () => `Ownership can only go to an admin or creator. Invite someone or change a member's role on the Team page first.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const ownership_choose_go_to_team = () => `Go to Team`


/**
 * @param {{ name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const ownership_confirm_title = (params) => `Offer ownership to ${params.name}?`


/**
 * @param {{ name: NonNullable<unknown>, date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const ownership_confirm_lede = (params) => `${params.name} becomes the owner only when they accept. The offer expires on ${params.date}, and you can cancel it until then.`


/**
 * @param {{ name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const ownership_confirm_money = (params) => `From the moment ${params.name} accepts, the organisation's share of every sale goes to ${params.name}.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const ownership_confirm_earned = () => `Money already earned before then stays yours — including anything still waiting to be paid out.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const ownership_confirm_admin = () => `You'll become an admin: you can keep running the organisation, but can't transfer it or receive its money.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const ownership_confirm_subscription_title = () => `Your subscription income will stop.`


/**
 * @param {{ orgName: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const ownership_confirm_subscription_body = (params) => `Subscription money isn't split by content: it's shared out by revenue-share agreements, and the rest goes to the owner. You don't have a subscription agreement with ${params.orgName}, so after the transfer you'd receive none of it. One-off sales of your own content still pay you.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const ownership_confirm_subscription_cta = () => `Set up an agreement first`


/**
 * @param {{ name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const ownership_confirm_payouts_title = (params) => `${params.name} hasn't set up payouts yet.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const ownership_confirm_payouts_body = () => `If they accept before setting them up, the organisation's money is held for them until they do.`


/**
 * @param {{ orgName: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const ownership_confirm_type_label = (params) => `Type ${params.orgName} to confirm`


/**
 * @param {{ name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const ownership_confirm_email_note = (params) => `${params.name}, you and the organisation's other admins are emailed when ownership changes.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const ownership_confirm_back = () => `Back`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const ownership_confirm_send = () => `Send offer`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const ownership_recipient_title = () => `Ownership offer`


/**
 * @param {{ name: NonNullable<unknown>, orgName: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const ownership_recipient_lede = (params) => `${params.name} has offered you ownership of ${params.orgName}.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const ownership_recipient_point_owner = () => `You'll become the owner and receive the organisation's share of every sale from the moment you accept.`


/**
 * @param {{ name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const ownership_recipient_point_previous = (params) => `${params.name} becomes an admin. Money earned before today stays with ${params.name}.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const ownership_recipient_point_transfer = () => `Only you will be able to transfer the organisation in future, and you'll need to before you can leave it.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const ownership_recipient_agreements_title = () => `Revenue-share agreements you'd take on`


/**
 * @param {{ share: NonNullable<unknown>, date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const ownership_recipient_agreement_subscription = (params) => `Subscriptions · ${params.share} of the pool · since ${params.date}`


/**
 * @param {{ share: NonNullable<unknown>, date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const ownership_recipient_agreement_purchase = (params) => `One-off sales · ${params.share} · since ${params.date}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const ownership_recipient_agreements_note = () => `These keep paying after you accept. As owner you can end any of them from Agreements.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const ownership_recipient_agreements_none = () => `None — all subscription income after the platform's fee comes to you.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const ownership_recipient_payouts_title = () => `Your payouts aren't set up yet.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const ownership_recipient_payouts_body = () => `You can accept now — the organisation's money is held for you until you finish setting up payouts.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const ownership_recipient_accept = () => `Accept ownership`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const ownership_recipient_decline = () => `Decline`


/**
 * @param {{ date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const ownership_recipient_expires = (params) => `This offer expires on ${params.date}.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const ownership_recipient_declined = () => `You declined the ownership offer.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const ownership_offer_closed = () => `This ownership offer is no longer open.`


/**
 * @param {{ name: NonNullable<unknown>, orgName: NonNullable<unknown>, date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const ownership_banner = (params) => `${params.name} has offered you ownership of ${params.orgName}. Respond by ${params.date}.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const ownership_banner_cta = () => `Review offer`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const ownership_error_load = () => `Ownership details couldn't be loaded.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const ownership_error_generic = () => `That didn't work. Please try again.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const ownership_error_confirm_name = () => `That doesn't match the organisation's name — check the spelling, or reload if it was just renamed.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const ownership_error_validation = () => `That wasn't accepted. Check the details and try again.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const ownership_error_not_owner = () => `Only the owner can do that. Ownership may have changed — reload to see the latest.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const ownership_error_forbidden = () => `You don't have permission to do that. This offer may have been made to someone else.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const ownership_error_not_found = () => `This offer no longer exists.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const ownership_error_not_open = () => `This offer is no longer open — it was accepted, declined, cancelled or has expired.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const ownership_error_conflict = () => `There's already an open offer. Cancel it before sending a new one.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const ownership_error_transfer_required = () => `The owner can't be removed or have their role changed. Transfer ownership from Settings first.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const ownership_error_ineligible = () => `That person can't be offered ownership. Only active admins and creators can.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const ownership_error_rate_limited = () => `Too many attempts. Wait a minute and try again.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const team_owner_transfer = () => `Transfer ownership`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const team_owner_view_ownership = () => `Ownership settings`


/**
 * @param {{ name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const team_remove_title = (params) => `Remove ${params.name}?`


/**
 * @param {{ name: NonNullable<unknown>, orgName: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const team_remove_title_from_org = (params) => `Remove ${params.name} from ${params.orgName}?`


/**
 * @param {{ name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const team_remove_loses_access = (params) => `${params.name} loses access to this studio straight away.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const team_remove_loses_access_unnamed = () => `This member loses access to this studio straight away.`


/**
 * @param {{ name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const team_remove_nothing_else = (params) => `${params.name} loses access to this studio straight away. Nothing else changes: ${params.name} has nothing on sale and no agreements here.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const team_remove_nothing_else_unnamed = () => `This member loses access to this studio straight away. Nothing else changes: they have nothing on sale and no agreements here.`


/**
 * @param {{ name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const team_remove_confirm_named = (params) => `Remove ${params.name}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const team_remove_confirm_member = () => `Remove member`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const team_remove_checking = () => `Checking what else this affects…`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const team_remove_group_now = () => `Stops now`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const team_remove_group_later = () => `Ends later`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const team_remove_group_kept = () => `Kept`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const team_remove_agreements_one = () => `1 revenue-share agreement ends`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const team_remove_agreements_other = (params) => `${params.count} revenue-share agreements end`


/**
 * @param {{ name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const team_remove_agreements_detail = (params) => `${params.name} stops earning from new sales and subscriptions.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const team_remove_agreements_detail_unnamed = () => `This member stops earning from new sales and subscriptions.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const team_remove_items_one = () => `1 item`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const team_remove_items_other = (params) => `${params.count} items`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const team_remove_courses_one = () => `1 course`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const team_remove_courses_other = (params) => `${params.count} courses`


/**
 * @param {{ things: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const team_remove_off_sale_one = (params) => `${params.things} comes off sale`


/**
 * @param {{ things: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const team_remove_off_sale_other = (params) => `${params.things} come off sale`


/**
 * @param {{ items: NonNullable<unknown>, courses: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const team_remove_off_sale_both = (params) => `${params.items} and ${params.courses} come off sale`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const team_remove_off_sale_detail_one = () => `No one new can buy or find it. Drafts aren't touched.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const team_remove_off_sale_detail_other = () => `No one new can buy or find them. Drafts aren't touched.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const team_remove_course_subscriptions_one = () => `1 course subscription cancels when its current period ends`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const team_remove_course_subscriptions_other = (params) => `${params.count} course subscriptions cancel when their current period ends`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const team_remove_course_subscriptions_detail_one = () => `The subscriber keeps access until then, won't be charged again, and we'll email them.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const team_remove_course_subscriptions_detail_other = () => `They keep access until then, won't be charged again, and we'll email them.`


/**
 * @param {{ name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const team_remove_tier_subscribers_one = (params) => `1 tier subscriber keeps ${params.name}'s content until their next renewal`


/**
 * @param {{ count: NonNullable<unknown>, name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const team_remove_tier_subscribers_other = (params) => `${params.count} tier subscribers keep ${params.name}'s content until their next renewal`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const team_remove_tier_subscribers_unnamed_one = () => `1 tier subscriber keeps this member's content until their next renewal`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const team_remove_tier_subscribers_unnamed_other = (params) => `${params.count} tier subscribers keep this member's content until their next renewal`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const team_remove_tier_subscribers_detail = () => `After that, it's no longer in their subscription.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const team_remove_kept_lead = () => `One-off buyers keep what they bought`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const team_remove_kept_detail = () => `Anyone who bought an item or course keeps access.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const team_remove_preview_error_title = () => `We couldn't load what this removal affects.`


/**
 * @param {{ name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const team_remove_preview_error_body = (params) => `You can still remove ${params.name}. The removal works the same either way.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const team_remove_preview_error_body_unnamed = () => `You can still remove this member. The removal works the same either way.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const team_remove_preview_retry = () => `Try again`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_nav_label = () => `Support`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_nav_refunds = () => `Refunds`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_nav_queue = () => `Queue`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_nav_queue_waiting = (params) => `${params.count} waiting`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_refunds_title = () => `Refunds`


/**
 * @param {{ days: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_refunds_description = (params) => `Find a charge to see how it was split and to refund it. Refunds can be made up to ${params.days} days after the payment.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_search_placeholder = () => `Email, purchase or subscription ID, or Stripe ID`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_search_button = () => `Search`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_search_clear = () => `Clear search`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_search_hint = () => `Buyer email, purchase or subscription ID, or a Stripe ID`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_search_too_short = () => `Type at least 3 characters.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_search_loading = () => `Searching…`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_search_error_lead = () => `The search didn't run.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_try_again_soon = () => `Try again in a moment.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_charge_heading = () => `Charge`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_search_count_one = () => `1 charge`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_search_count_many = (params) => `${params.count} charges`


/**
 * @param {{ charges: NonNullable<unknown>, name: NonNullable<unknown>, matched: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_search_summary_for = (params) => `${params.charges} for ${params.name} · matched by ${params.matched} · newest first`


/**
 * @param {{ charges: NonNullable<unknown>, matched: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_search_summary = (params) => `${params.charges} · matched by ${params.matched} · newest first`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_matched_email = () => `buyer email`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_matched_uuid = () => `purchase or subscription ID`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_matched_subscription = () => `subscription ID`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_matched_payment = () => `payment ID`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_matched_charge = () => `charge ID`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_empty_title = () => `No charge found`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_empty_id = () => `Nothing on this platform matches that payment ID. Check it was copied in full, or search by the buyer's email.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_empty_email = () => `Nothing on this platform matches that email. Check the spelling, or search by a payment ID.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_empty_other = () => `Search by the buyer's exact email, a purchase or subscription ID, or a Stripe ID.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_results_label = () => `Charges found`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_no_charge_id = () => `Stripe names no charge for this payment, so it can't be refunded here.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_pagination_label = () => `Pages of results`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_pagination_previous = () => `Previous`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_pagination_next = () => `Next`


/**
 * @param {{ page: NonNullable<unknown>, total: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_pagination_status = (params) => `Page ${params.page} of ${params.total}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_col_paid = () => `Paid`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_col_charge = () => `Charge`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_col_buyer = () => `Buyer`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_col_amount = () => `Amount`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_col_status = () => `Status`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_col_window = () => `Refund window`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_col_payee = () => `Payee`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_col_share = () => `Share`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_col_payout = () => `Payout`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_col_taken = () => `Taken back so far`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_col_made = () => `Made`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_col_reason = () => `Reason`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_col_by = () => `By`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_col_emailed = () => `Emailed`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_col_opened = () => `Opened`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_col_bank_reason = () => `Bank's reason`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_col_failed = () => `Failed`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_col_buyer_charge = () => `Buyer and charge`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_col_refund = () => `Refund`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_col_why_failed = () => `Why it failed`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_col_taken_from_payees = () => `Taken from payees`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_col_actions = () => `Actions`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_col_recorded = () => `Recorded`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_col_who_owes = () => `Who owes`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_col_owes = () => `Owes`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_col_from = () => `From`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_col_why = () => `Why`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_kind_purchase = () => `Purchase`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_kind_subscription_invoice = () => `Subscription invoice`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_kind_course_plan_invoice = () => `Course plan invoice`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_interval_month = () => `monthly`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_interval_year = () => `yearly`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_plan_interval_month = () => `monthly plan`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_plan_interval_year = () => `yearly plan`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_status_paid = () => `Paid`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_status_refunded = () => `Refunded`


/**
 * @param {{ amount: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_refunded_note = (params) => `−${params.amount} refunded`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_chargeback_inquiry = () => `Inquiry`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_chargeback_open = () => `Chargeback open`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_chargeback_won = () => `Chargeback won`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_chargeback_lost = () => `Chargeback lost`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_window_open = () => `Open`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_window_closed = () => `Closed`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_window_open_long = () => `Window open`


/**
 * @param {{ date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_window_closed_long = (params) => `Window closed ${params.date}`


/**
 * @param {{ date: NonNullable<unknown>, left: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_window_closes = (params) => `Closes ${params.date} · ${params.left}`


/**
 * @param {{ date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_window_closed_on = (params) => `Closed ${params.date}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_window_lifted = () => `No time limit`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_window_lifted_why = () => `The chargeback was won late`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_window_lifted_long = () => `No time limit: the chargeback was won late`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_days_left_one = () => `1 day left`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_days_left = (params) => `${params.count} days left`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_days_left_less = () => `less than a day left`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_deleted = () => `Deleted`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_back_to_results = () => `Back to results`


/**
 * @param {{ title: NonNullable<unknown>, amount: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_charge_title = (params) => `${params.title} · ${params.amount}`


/**
 * @param {{ left: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_window_badge_open = (params) => `Refund window open · ${params.left}`


/**
 * @param {{ date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_window_badge_closed = (params) => `Refund window closed ${params.date}`


/**
 * @param {{ date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_paid_at = (params) => `Paid ${params.date}`


/**
 * @param {{ brand: NonNullable<unknown>, last4: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_card = (params) => `${params.brand} ending ${params.last4}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_charge_card_title = () => `The charge`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_kv_buyer = () => `Buyer`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_kv_subscriber = () => `Subscriber`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_kv_item = () => `Item`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_kv_plan = () => `Plan`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_kv_period = () => `Period paid for`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_kv_subscription = () => `Subscription`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_kv_paid = () => `Paid`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_kv_amount = () => `Amount`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_kv_window = () => `Refund window`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_kv_stripe = () => `Stripe`


/**
 * @param {{ amount: NonNullable<unknown>, refunded: NonNullable<unknown>, left: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_amount_partial = (params) => `${params.amount} · ${params.refunded} refunded · ${params.left} left to refund`


/**
 * @param {{ amount: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_amount_none = (params) => `${params.amount} · nothing refunded`


/**
 * @param {{ amount: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_amount_full = (params) => `${params.amount} · refunded in full`


/**
 * @param {{ amount: NonNullable<unknown>, date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_amount_outside_stripe = (params) => `${params.amount} · refunded outside Stripe on ${params.date}`


/**
 * @param {{ amount: NonNullable<unknown>, lost: NonNullable<unknown>, owed: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_amount_short_loss_owed = (params) => `${params.amount} · ${params.lost} back through the lost chargeback · ${params.owed} still owed to the buyer`


/**
 * @param {{ amount: NonNullable<unknown>, lost: NonNullable<unknown>, paid: NonNullable<unknown>, dates: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_amount_short_loss_paid = (params) => `${params.amount} · ${params.lost} back through the lost chargeback · ${params.paid} paid another way (${params.dates})`


/**
 * @param {{ amount: NonNullable<unknown>, lost: NonNullable<unknown>, paid: NonNullable<unknown>, owed: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_amount_short_loss_owed_paid = (params) => `${params.amount} · ${params.lost} back through the lost chargeback · ${params.paid} paid another way · ${params.owed} still owed to the buyer`


/**
 * @param {{ amount: NonNullable<unknown>, paid: NonNullable<unknown>, owed: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_amount_owed_again = (params) => `${params.amount} · ${params.paid} paid another way · chargeback won late · ${params.owed} owed to the buyer again`


/**
 * @param {{ amount: NonNullable<unknown>, paid: NonNullable<unknown>, dates: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_amount_paid_again = (params) => `${params.amount} · ${params.paid} paid another way (${params.dates})`


/**
 * @param {{ first: NonNullable<unknown>, second: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_paid_another_way_dates = (params) => `${params.first}, ${params.second}`


/**
 * @param {{ date: NonNullable<unknown>, left: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_window_open_until = (params) => `Open until ${params.date} (${params.left})`


/**
 * @param {{ date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_window_closed_at = (params) => `Closed on ${params.date}`


/**
 * @param {{ start: NonNullable<unknown>, end: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_period_current = (params) => `${params.start} – ${params.end} · the current period's payment`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_period_earlier = () => `An earlier period's payment`


/**
 * @param {{ date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_subscription_renews = (params) => `renews ${params.date}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_subscription_active = () => `Active`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_subscription_cancelled = () => `Cancelled`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_subscription_past_due = () => `Past due`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_subscription_paused = () => `Paused`


/**
 * @param {{ status: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_subscription_other = (params) => `${params.status}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_copy_charge_id = () => `Copy the charge ID`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_copied = () => `Copied`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_item_unknown = () => `No item recorded`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_not_found_title = () => `No record of this charge`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_not_found_body = () => `This platform holds no record of that charge. It may belong to another environment, or not be ours at all.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_load_error_lead = () => `We couldn't load this charge.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_reload_error_lead = () => `We couldn't reload this charge.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_reload_error_body = () => `What's shown may be out of date. Try again before you refund it.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_try_again = () => `Try again`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_trying_again = () => `Trying again…`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_loading_charge = () => `Loading the charge…`


/**
 * @param {{ amount: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_split_title = (params) => `How the ${params.amount} was split`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_split_desc_purchase = () => `As recorded for this charge, one row per payee. Payouts reach a bank only after the 14-day window, so a refund in the window takes money back from the payee's Stripe balance or from a payout not yet made.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_split_desc_invoice = () => `Recorded for this invoice's charge. The subscription itself holds only the current price's split, so these rows are the record.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_payee_platform_fee = () => `Platform fee`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_payee_creator = () => `Creator`


/**
 * @param {{ share: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_payee_creator_agreement = (params) => `Creator · ${params.share} agreement`


/**
 * @param {{ name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_payee_org_fee = (params) => `Organisation fee · paid to ${params.name}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_payee_org_fee_no_owner = () => `Organisation fee · no owner yet`


/**
 * @param {{ name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_payee_creator_to_owner = (params) => `Creator's share · paid to ${params.name}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_payee_unknown = () => `Unknown payee`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_payout_kept = () => `Kept by the platform`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_payout_paid = () => `Paid`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_payout_pending = () => `Pending`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_payout_failed = () => `Failed`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_payout_reversed = () => `Reversed`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_payout_cancelled_by_refund = () => `Cancelled by a refund`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_payout_cancelled_by_dispute = () => `Cancelled by a chargeback`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_payout_reason_connect_not_ready = () => `Payout setup not finished`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_payout_reason_connect_restricted = () => `Payout account restricted`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_payout_reason_transfer_failed = () => `The transfer failed and is retried`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_payout_reason_min_transfer_floor = () => `Waits until it reaches the smallest transfer`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_payout_reason_no_owner = () => `No owner to pay yet`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_taken_nothing = () => `Nothing`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_taken_platform = () => `The platform bore its share`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_taken_reversed = () => `Transfer reversed`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_taken_reduced = () => `Payout reduced before it's paid`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_taken_cancelled = () => `Payout cancelled before it's paid`


/**
 * @param {{ amount: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_owed = (params) => `${params.amount} owed`


/**
 * @param {{ amount: NonNullable<unknown>, how: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_taken_line = (params) => `Taken back so far: ${params.amount} · ${params.how}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_taken_line_nothing = () => `Nothing taken back so far`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_total = () => `Total`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_history_show = () => `Show history`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_history_hide = () => `Hide history`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_refunds_card_title = () => `Refunds on this charge`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_refunds_none = () => `None yet.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_refund_pending = () => `Pending`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_refund_requires_action = () => `Waiting on the customer`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_refund_succeeded = () => `Succeeded`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_refund_failed = () => `Failed`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_refund_canceled = () => `Cancelled`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_refund_covered = () => `Covered`


/**
 * @param {{ refundId: NonNullable<unknown>, amount: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_refund_covered_by = (params) => `Included in refund ${params.refundId} (${params.amount}), so nothing more is owed for it.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_taking_back = () => `Taking back shares…`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_emailed_not_yet = () => `Not yet`


/**
 * @param {{ by: NonNullable<unknown>, date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_refund_by_emailed = (params) => `By ${params.by} · emailed ${params.date}`


/**
 * @param {{ by: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_refund_by_not_emailed = (params) => `By ${params.by} · not emailed yet`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_by_dashboard = () => `Stripe Dashboard`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_by_platform = () => `The platform`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_reason_requested_by_customer = () => `Requested by customer`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_reason_duplicate = () => `Duplicate`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_reason_fraudulent = () => `Fraudulent`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_reason_none = () => `No reason given`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_refresh = () => `Refresh`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_chargebacks_title = () => `Chargebacks`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_chargebacks_none = () => `None on this charge.`


/**
 * @param {{ date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_chargebacks_settling = (params) => `The bank decided this chargeback for us on ${params.date}, after it was lost. The creators are being paid back; a step that fails is tried again within the hour.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_chargeback_won_late = () => `Won late`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_chargeback_paying_back = () => `Paying the creators back`


/**
 * @param {{ date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_chargeback_lost_on = (params) => `Lost ${params.date}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_chargeback_appeal_needs_response = () => `Appeal: needs a response in Stripe`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_chargeback_appeal_under_review = () => `Appeal under review`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_dispute_needs_response = () => `Needs response`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_dispute_under_review = () => `Under review`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_dispute_warning_needs_response = () => `Inquiry: needs response`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_dispute_warning_under_review = () => `Inquiry under review`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_dispute_warning_closed = () => `Inquiry closed`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_dispute_won = () => `Won`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_dispute_lost = () => `Lost`


/**
 * @param {{ status: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_dispute_other = (params) => `${params.status}`


/**
 * @param {{ date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_respond_by = (params) => `Respond by ${params.date}`


/**
 * @param {{ date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_opened_on = (params) => `Opened ${params.date}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_form_title = () => `Refund this charge`


/**
 * @param {{ amount: NonNullable<unknown>, date: NonNullable<unknown>, time: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_form_left = (params) => `${params.amount} is left to refund. The window closes on ${params.date} at ${params.time}.`


/**
 * @param {{ amount: NonNullable<unknown>, date: NonNullable<unknown>, time: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_form_can = (params) => `${params.amount} can be refunded. The window closes on ${params.date} at ${params.time}.`


/**
 * @param {{ amount: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_form_can_lifted = (params) => `${params.amount} can be refunded. No time limit: the chargeback was won late.`


/**
 * @param {{ amount: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_form_left_lifted = (params) => `${params.amount} is left to refund. No time limit: the chargeback was won late.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_form_how_much = () => `How much`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_form_part = () => `Part of it`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_form_amount_label = () => `Amount to refund, in pounds`


/**
 * @param {{ max: NonNullable<unknown>, buyer: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_form_part_hint_keeps = (params) => `Up to ${params.max}. ${params.buyer} keeps access.`


/**
 * @param {{ max: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_form_part_hint_runs = (params) => `Up to ${params.max}. The subscription keeps running.`


/**
 * @param {{ buyer: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_form_part_keeps = (params) => `${params.buyer} keeps access.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_form_part_runs = () => `The subscription keeps running.`


/**
 * @param {{ amount: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_form_all_left = (params) => `All that's left · ${params.amount}`


/**
 * @param {{ amount: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_form_all = (params) => `All of it · ${params.amount}`


/**
 * @param {{ buyer: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_form_all_hint_loses = (params) => `Completes the refund of the charge. ${params.buyer} loses access.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_form_all_hint_cancels = () => `Cancels the subscription now.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_form_all_hint_runs = () => `The subscription keeps running: this isn't the current period's payment.`


/**
 * @param {{ max: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_form_amount_invalid = (params) => `Enter an amount from £0.01 up to ${params.max}.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_form_reason = () => `Reason`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_form_reason_help = () => `Stripe's reasons: requested by customer, duplicate, or fraudulent. Fraudulent also adds the card and email to Stripe's block lists.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_form_inquiry = () => `The buyer's bank has asked about this charge (an inquiry). A full refund resolves it; after a part refund it can still become a chargeback.`


/**
 * @param {{ amount: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_form_review = (params) => `Review refund of ${params.amount}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_form_review_idle = () => `Review refund`


/**
 * @param {{ amount: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_preview_heading = (params) => `What ${params.amount} takes back`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_preview_choose = () => `Choose how much to refund to see what it takes back.`


/**
 * @param {{ amount: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_preview_loading = (params) => `Working out what ${params.amount} takes back…`


/**
 * @param {{ amount: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_preview_error = (params) => `We couldn't work out what ${params.amount} takes back. Try again in a moment.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_preview_refused_lead = () => `This charge has changed since it loaded.`


/**
 * @param {{ amount: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_preview_refused_body = (params) => `${params.amount} may no longer fit: reload it to see what's left.`


/**
 * @param {{ amount: NonNullable<unknown>, payees: NonNullable<unknown>, platform: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_preview_announce = (params) => `Refund ${params.amount}: payees give back ${params.payees}, the platform bears ${params.platform}.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_preview_rounding = () => `Rounding`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_preview_total = () => `Refund`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_preview_payees = () => `Payees give back`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_preview_platform = () => `The platform bears`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_preview_fee = () => `Stripe's fee, not returned`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_preview_fee_unknown = () => `Not known`


/**
 * @param {{ name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_preview_debt_one = (params) => `If ${params.name}'s Stripe balance is too low, the reversal goes to the support queue as a creator debt.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_preview_debt_many = () => `If a payee's Stripe balance is too low, their reversal goes to the support queue as a creator debt.`


/**
 * @param {{ buyer: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_access_keeps_lead = (params) => `${params.buyer} keeps access`


/**
 * @param {{ title: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_access_keeps_body = (params) => `to ${params.title}. A part refund doesn't end access.`


/**
 * @param {{ buyer: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_access_loses_lead = (params) => `${params.buyer} loses access`


/**
 * @param {{ title: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_access_loses_body = (params) => `to ${params.title}. A full refund ends access.`


/**
 * @param {{ buyer: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_access_cancelled_lead = (params) => `${params.buyer} loses access.`


/**
 * @param {{ buyer: NonNullable<unknown>, title: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_access_cancelled_body = (params) => `This is the payment for the current period, so a full refund cancels ${params.buyer}'s ${params.title} subscription now. A part refund, or a full refund of an earlier period's payment, leaves it running.`


/**
 * @param {{ buyer: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_access_runs_lead = (params) => `${params.buyer}'s subscription keeps running.`


/**
 * @param {{ title: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_access_runs_body = (params) => `A part refund, or a full refund of an earlier period's payment, doesn't cancel ${params.title}.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_blocked_lead = () => `This charge can't be refunded here.`


/**
 * @param {{ date: NonNullable<unknown>, time: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_blocked_window = (params) => `The 14-day refund window closed on ${params.date} at ${params.time}.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_blocked_window_unknown = () => `The 14-day refund window has closed.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_blocked_chargeback_open_lead = () => `This charge has an open chargeback, so it can't be refunded.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_blocked_chargeback_lost_lead = () => `This charge has a lost chargeback, so it can't be refunded.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_blocked_chargeback_body = () => `Stripe doesn't refund a charged-back payment. The chargeback decides the money; answer it in the Stripe Dashboard.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_blocked_nothing = () => `Nothing is left to refund on this charge.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_blocked_chargeback_settling_lead = () => `This payment's chargeback was decided for us, and the creators are still being paid back.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_blocked_chargeback_settling_body = () => `Refunds wait until that finishes. A step that fails is retried every hour, and one that keeps failing is settled by hand.`


/**
 * @param {{ date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_blocked_refunded_outside_stripe_lead = (params) => `Refunded outside Stripe on ${params.date}.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_blocked_refunded_outside_stripe_body = () => `Don't refund this charge here.`


/**
 * @param {{ owed: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_short_loss_lead = (params) => `${params.owed} is still owed to the buyer.`


/**
 * @param {{ amount: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_short_loss_why_unavailable = (params) => `This payment was blocked because the item was no longer available, so the buyer is owed all ${params.amount} back.`


/**
 * @param {{ amount: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_short_loss_why_duplicate = (params) => `This was a second payment for an item the buyer already had, so they're owed all ${params.amount} back.`


/**
 * @param {{ refunded: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_short_loss_refunded_stripe = (params) => `${params.refunded} has been refunded through Stripe.`


/**
 * @param {{ refunded: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_short_loss_refunded_elsewhere = (params) => `${params.refunded} was refunded another way, after a refund through Stripe failed.`


/**
 * @param {{ paid: NonNullable<unknown>, date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_short_loss_paid_before = (params) => `${params.paid} was paid to them another way on ${params.date}.`


/**
 * @param {{ lost: NonNullable<unknown>, owed: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_short_loss_bank = (params) => `The bank returned ${params.lost} through the lost chargeback, and Stripe won't refund a charged-back payment, so pay the other ${params.owed} another way, such as a bank transfer, then mark it here.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_short_loss_hourly = () => `Until it's marked, support is alerted about it every hour.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_short_loss_mark = () => `Mark as paid another way`


/**
 * @param {{ lost: NonNullable<unknown>, paid: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_short_loss_paid_note = (params) => `The bank returned ${params.lost} through the lost chargeback; the other ${params.paid} was paid another way.`


/**
 * @param {{ owed: NonNullable<unknown>, buyer: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_short_loss_dialog_title = (params) => `Mark ${params.owed} as paid to ${params.buyer}?`


/**
 * @param {{ item: NonNullable<unknown>, date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_short_loss_dialog_description = (params) => `${params.item} · paid ${params.date} · chargeback lost`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_short_loss_fact_paid = () => `The buyer paid`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_short_loss_fact_lost = () => `Back through the lost chargeback`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_short_loss_fact_owed = () => `Still owed, to pay another way`


/**
 * @param {{ buyer: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_short_loss_dialog_paid_first_lead = (params) => `Only mark it once ${params.buyer} has the money.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_short_loss_dialog_paid_first = () => `This doesn't send anything: it records that you paid the rest outside Stripe.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_short_loss_dialog_follows = () => `The hourly alert stops for this payment, and the charge can't be refunded through Stripe again. A mark can't be undone here.`


/**
 * @param {{ owed: NonNullable<unknown>, paid: NonNullable<unknown>, total: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_short_loss_dialog_adds = (params) => `This adds ${params.owed} to the ${params.paid} already marked: ${params.total} paid another way in all.`


/**
 * @param {{ owed: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_short_loss_dialog_submit = (params) => `Mark ${params.owed} as paid`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_short_loss_failed_lead = () => `We couldn't save that, so nothing has changed.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_short_loss_failed = () => `Try again in a moment.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_short_loss_session_ended = () => `Nothing was marked. Sign in again, then reload this page.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_short_loss_done_lead = () => `Marked as paid another way.`


/**
 * @param {{ owed: NonNullable<unknown>, buyer: NonNullable<unknown>, date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_short_loss_done = (params) => `${params.owed} to ${params.buyer}, on ${params.date}. The hourly alert stops for this payment.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_short_loss_already_lead = () => `Already marked as paid another way`


/**
 * @param {{ date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_short_loss_already = (params) => `on ${params.date}, so nothing changed.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_short_loss_changed_lead = () => `What's owed on this payment changed since it was loaded, so nothing was marked.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_short_loss_changed = () => `It has been reloaded: check it again.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_short_loss_refused_not_short = () => `Nothing is owed on this payment any more, so nothing was marked: the buyer has all of it back.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_short_loss_refused_no_lost_dispute = () => `This payment no longer has a lost chargeback, so nothing was marked. The bank may have decided it again: check the chargeback.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_short_loss_refused_not_blocked = () => `Only a blocked payment is owed the rest of a lost chargeback, so nothing was marked.`


/**
 * @param {{ owed: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_owed_again_lead = (params) => `${params.owed} is owed to the buyer again.`


/**
 * @param {{ amount: NonNullable<unknown>, paid: NonNullable<unknown>, date: NonNullable<unknown>, lost: NonNullable<unknown>, owed: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_owed_again_body_unavailable = (params) => `This payment was blocked, so the buyer is owed all ${params.amount} back. ${params.paid} was paid to them another way on ${params.date}, after the chargeback was lost. The chargeback was then won late, so the bank took back the ${params.lost} it had returned to them. This charge can't be refunded through Stripe, so pay the other ${params.owed} another way, such as a bank transfer, then mark it here.`


/**
 * @param {{ amount: NonNullable<unknown>, paid: NonNullable<unknown>, date: NonNullable<unknown>, lost: NonNullable<unknown>, owed: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_owed_again_body_duplicate = (params) => `This was a second payment for an item the buyer already had, so they're owed all ${params.amount} back. ${params.paid} was paid to them another way on ${params.date}, after the chargeback was lost. The chargeback was then won late, so the bank took back the ${params.lost} it had returned to them. This charge can't be refunded through Stripe, so pay the other ${params.owed} another way, such as a bank transfer, then mark it here.`


/**
 * @param {{ amount: NonNullable<unknown>, paid: NonNullable<unknown>, date: NonNullable<unknown>, lost: NonNullable<unknown>, refunded: NonNullable<unknown>, owed: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_owed_again_refunded_unavailable = (params) => `This payment was blocked, so the buyer is owed all ${params.amount} back. ${params.paid} was paid to them another way on ${params.date}, after the chargeback was lost. The chargeback was then won late, so the bank took back the ${params.lost} it had returned to them, and ${params.refunded} has been refunded through Stripe. This charge can't be refunded through Stripe, so pay the other ${params.owed} another way, such as a bank transfer, then mark it here.`


/**
 * @param {{ amount: NonNullable<unknown>, paid: NonNullable<unknown>, date: NonNullable<unknown>, lost: NonNullable<unknown>, refunded: NonNullable<unknown>, owed: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_owed_again_refunded_duplicate = (params) => `This was a second payment for an item the buyer already had, so they're owed all ${params.amount} back. ${params.paid} was paid to them another way on ${params.date}, after the chargeback was lost. The chargeback was then won late, so the bank took back the ${params.lost} it had returned to them, and ${params.refunded} has been refunded through Stripe. This charge can't be refunded through Stripe, so pay the other ${params.owed} another way, such as a bank transfer, then mark it here.`


/**
 * @param {{ amount: NonNullable<unknown>, paid: NonNullable<unknown>, date: NonNullable<unknown>, lost: NonNullable<unknown>, elsewhere: NonNullable<unknown>, owed: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_owed_again_elsewhere_unavailable = (params) => `This payment was blocked, so the buyer is owed all ${params.amount} back. ${params.paid} was paid to them another way on ${params.date}, after the chargeback was lost. The chargeback was then won late, so the bank took back the ${params.lost} it had returned to them, and ${params.elsewhere} was refunded another way. This charge can't be refunded through Stripe, so pay the other ${params.owed} another way, such as a bank transfer, then mark it here.`


/**
 * @param {{ amount: NonNullable<unknown>, paid: NonNullable<unknown>, date: NonNullable<unknown>, lost: NonNullable<unknown>, elsewhere: NonNullable<unknown>, owed: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_owed_again_elsewhere_duplicate = (params) => `This was a second payment for an item the buyer already had, so they're owed all ${params.amount} back. ${params.paid} was paid to them another way on ${params.date}, after the chargeback was lost. The chargeback was then won late, so the bank took back the ${params.lost} it had returned to them, and ${params.elsewhere} was refunded another way. This charge can't be refunded through Stripe, so pay the other ${params.owed} another way, such as a bank transfer, then mark it here.`


/**
 * @param {{ amount: NonNullable<unknown>, paid: NonNullable<unknown>, date: NonNullable<unknown>, lost: NonNullable<unknown>, refunded: NonNullable<unknown>, elsewhere: NonNullable<unknown>, owed: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_owed_again_both_unavailable = (params) => `This payment was blocked, so the buyer is owed all ${params.amount} back. ${params.paid} was paid to them another way on ${params.date}, after the chargeback was lost. The chargeback was then won late, so the bank took back the ${params.lost} it had returned to them, ${params.refunded} has been refunded through Stripe, and ${params.elsewhere} was refunded another way. This charge can't be refunded through Stripe, so pay the other ${params.owed} another way, such as a bank transfer, then mark it here.`


/**
 * @param {{ amount: NonNullable<unknown>, paid: NonNullable<unknown>, date: NonNullable<unknown>, lost: NonNullable<unknown>, refunded: NonNullable<unknown>, elsewhere: NonNullable<unknown>, owed: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_owed_again_both_duplicate = (params) => `This was a second payment for an item the buyer already had, so they're owed all ${params.amount} back. ${params.paid} was paid to them another way on ${params.date}, after the chargeback was lost. The chargeback was then won late, so the bank took back the ${params.lost} it had returned to them, ${params.refunded} has been refunded through Stripe, and ${params.elsewhere} was refunded another way. This charge can't be refunded through Stripe, so pay the other ${params.owed} another way, such as a bank transfer, then mark it here.`


/**
 * @param {{ item: NonNullable<unknown>, date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_owed_again_dialog_description = (params) => `${params.item} · paid ${params.date} · chargeback won late`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_owed_again_fact_refunded = () => `Refunded through Stripe`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_fact_refunded_elsewhere = () => `Refunded another way`


/**
 * @param {{ date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_owed_again_fact_paid_before = (params) => `Paid another way on ${params.date}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_owed_again_fact_owed = () => `Owed again, to pay another way`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_owed_again_dialog_follows = () => `The hourly alert stops for this payment. A mark can't be undone here.`


/**
 * @param {{ paid: NonNullable<unknown>, dates: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_owed_again_paid_note = (params) => `The chargeback was lost, then won late: ${params.paid} was paid another way (${params.dates}).`


/**
 * @param {{ amount: NonNullable<unknown>, buyer: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_confirm_title = (params) => `Refund ${params.amount} to ${params.buyer}?`


/**
 * @param {{ name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_confirm_line_reversal = (params) => `${params.name} gives back, by transfer reversal`


/**
 * @param {{ name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_confirm_line_reduce = (params) => `${params.name}'s unpaid payout drops by`


/**
 * @param {{ name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_confirm_line_cancel = (params) => `${params.name}'s unpaid payout is cancelled`


/**
 * @param {{ name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_confirm_line_repay = (params) => `${params.name}'s re-pay payout drops by`


/**
 * @param {{ name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_confirm_line_person = (params) => `${params.name}'s share needs a person`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_confirm_line_platform = () => `The platform bears`


/**
 * @param {{ buyer: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_confirm_keeps = (params) => `${params.buyer} keeps access and is emailed once Stripe confirms the refund. A refund can't be undone.`


/**
 * @param {{ buyer: NonNullable<unknown>, title: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_confirm_loses = (params) => `${params.buyer} loses access to ${params.title} and is emailed once Stripe confirms the refund. A refund can't be undone.`


/**
 * @param {{ buyer: NonNullable<unknown>, title: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_confirm_cancelled = (params) => `${params.buyer}'s ${params.title} subscription is cancelled now, and ${params.buyer} is emailed once Stripe confirms the refund. A refund can't be undone.`


/**
 * @param {{ buyer: NonNullable<unknown>, title: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_confirm_runs = (params) => `${params.buyer}'s ${params.title} subscription keeps running, and ${params.buyer} is emailed once Stripe confirms the refund. A refund can't be undone.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_confirm_cancel = () => `Cancel`


/**
 * @param {{ amount: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_confirm_submit = (params) => `Refund ${params.amount}`


/**
 * @param {{ amount: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_outcome_pending_lead = (params) => `Refund of ${params.amount} requested.`


/**
 * @param {{ buyer: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_outcome_pending_body = (params) => `Stripe is still processing it (pending). The clawback, ${params.buyer}'s email and any change to access happen when Stripe confirms it.`


/**
 * @param {{ amount: NonNullable<unknown>, buyer: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_outcome_succeeded_lead = (params) => `Refunded ${params.amount} to ${params.buyer}.`


/**
 * @param {{ names: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_outcome_succeeded_named = (params) => `Stripe confirmed it. ${params.names} shares are taken back when Stripe's refund event arrives, usually within a minute.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_outcome_succeeded_body = () => `Stripe confirmed it. The payees' shares are taken back when Stripe's refund event arrives, usually within a minute.`


/**
 * @param {{ buyer: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_outcome_access_keeps = (params) => `${params.buyer} keeps access.`


/**
 * @param {{ buyer: NonNullable<unknown>, title: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_outcome_access_loses = (params) => `${params.buyer} loses access to ${params.title}.`


/**
 * @param {{ buyer: NonNullable<unknown>, title: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_outcome_access_cancelled = (params) => `${params.buyer}'s ${params.title} subscription is cancelled.`


/**
 * @param {{ buyer: NonNullable<unknown>, title: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_outcome_access_runs = (params) => `${params.buyer}'s ${params.title} subscription keeps running.`


/**
 * @param {{ status: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_outcome_stopped_lead = (params) => `Stripe recorded the refund as ${params.status}.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_outcome_stopped_body = () => `Nothing was refunded. A failed refund waits in the Queue for a person to decide.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_outcome_replayed_lead = () => `This refund was already made.`


/**
 * @param {{ amount: NonNullable<unknown>, date: NonNullable<unknown>, name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_outcome_replayed_by = (params) => `${params.amount} was refunded on ${params.date} by ${params.name}. Nothing new was refunded.`


/**
 * @param {{ amount: NonNullable<unknown>, date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_outcome_replayed = (params) => `${params.amount} was refunded on ${params.date}. Nothing new was refunded.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_outcome_changed_lead = () => `This charge changed since you opened it.`


/**
 * @param {{ who: NonNullable<unknown>, amount: NonNullable<unknown>, time: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_outcome_changed_who = (params) => `${params.who} refunded ${params.amount} at ${params.time}.`


/**
 * @param {{ left: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_outcome_changed_left = (params) => `${params.left} is now left to refund. Check the new amounts, then try again.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_outcome_changed_loading = () => `Reloading it now. Check the new amounts, then try again.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_outcome_refused_lead = () => `Stripe refused the refund.`


/**
 * @param {{ buyer: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_outcome_refused_disputed = (params) => `${params.buyer} has disputed this charge with their bank since you opened it, and Stripe doesn't refund a charged-back payment. Nothing was refunded and nothing changed.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_outcome_refused_other = () => `Nothing was refunded and nothing changed. Stripe's code is below.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_outcome_chargeback_lead = () => `This charge has a chargeback, so it can't be refunded.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_outcome_refunded_outside_stripe_lead = () => `This charge was refunded outside Stripe.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_outcome_nothing_body = () => `Someone refunded the rest since you opened it.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_outcome_too_large_lead = () => `That's more than is left to refund.`


/**
 * @param {{ max: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_outcome_too_large_body = (params) => `${params.max} is left. Check the new amounts, then try again.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_outcome_too_large_unknown = () => `Check the new amounts, then try again.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_outcome_signed_out_lead = () => `Your session has ended.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_outcome_signed_out_body = () => `Nothing was refunded. Sign in again, then reload this charge.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_session_ended_body = () => `Sign in again, then reload this page.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_outcome_rate_limited_lead = () => `Too many requests.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_outcome_rate_limited_body = () => `Nothing was refunded. Wait a minute, then try again.`


/**
 * @param {{ name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_outcome_share_of = (params) => `${params.name}'s`


/**
 * @param {{ first: NonNullable<unknown>, second: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_sentences_two = (params) => `${params.first} ${params.second}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_outcome_key_spent_lead = () => `Stripe already answered this exact refund.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_outcome_in_flight_lead = () => `A refund for this exact amount is still being processed.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_form_locked_until_reload = () => `Reload the charge before sending another refund: one may still be landing.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_outcome_in_flight_body = () => `Reload the charge in a minute to see it. Don't refund it again until then: the buyer could be refunded twice.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_outcome_key_spent_body = () => `Reload the charge first: a refund for this amount may still be landing. Stripe keeps its answer to the same refund of this charge for 24 hours. Change the amount, or use the Stripe Dashboard.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_outcome_failed_lead = () => `The refund couldn't be sent.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_outcome_failed_body = () => `Something went wrong before Stripe answered. Reload the charge before you try again: trying again never makes a second refund of the same amount.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_reload_charge = () => `Reload the charge`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_title = () => `Queue`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_description = () => `Money and notices our automatic runs couldn't finish. Oldest first. Each one needs a person to decide.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_tabs_label = () => `Queue sections`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_tab_failed = () => `Failed refunds`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_tab_debts = () => `Creator debts`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_failed_intro = () => `The buyer's bank sent these refunds back, so the money is in the platform's Stripe balance again. The payees' shares stay taken back until you decide.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_waiting_badge = () => `Waiting for the chargeback`


/**
 * @param {{ date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_waiting_note = (params) => `Opened ${params.date}. Nothing can be settled while the bank decides: if it's won, settle it here; if it's lost, what's still owed moves to the charge page.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_waiting_refund_badge = () => `Waiting for the payment's refund`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_waiting_refund_note = () => `The payment's own refund includes this. If Stripe won't make it, support is alerted to refund the payment by hand.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_debts_intro = () => `A refund or chargeback took more than the payee had in Stripe. One row per person, oldest debt first. Most are held by Stripe as a negative balance and come back from the payee's next earnings by themselves; a debt Stripe refused waits for you to settle it.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_failed_empty_title = () => `No failed refunds`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_failed_empty_body = () => `When a buyer's bank sends a refund back, it waits here for a person to decide.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_debts_empty_title = () => `No creator debts`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_debts_empty_body = () => `When a refund or chargeback can't take a payee's share back, it waits here.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_load_error_lead = () => `We couldn't load this list.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_loading = () => `Loading the queue…`


/**
 * @param {{ title: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_failed_charge_invoice_title = (params) => `${params.title} invoice`


/**
 * @param {{ date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_failed_part = (params) => `Part · made ${params.date}`


/**
 * @param {{ date: NonNullable<unknown>, name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_failed_part_by = (params) => `Part · made ${params.date} by ${params.name}`


/**
 * @param {{ date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_failed_full = (params) => `Full · made ${params.date}`


/**
 * @param {{ date: NonNullable<unknown>, name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_failed_full_by = (params) => `Full · made ${params.date} by ${params.name}`


/**
 * @param {{ made: NonNullable<unknown>, failed: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_failed_phone_part = (params) => `Part refund made ${params.made} · failed ${params.failed}`


/**
 * @param {{ made: NonNullable<unknown>, failed: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_failed_phone_full = (params) => `Full refund made ${params.made} · failed ${params.failed}`


/**
 * @param {{ date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_failed_size_unknown = (params) => `Full or part unknown · made ${params.date}`


/**
 * @param {{ date: NonNullable<unknown>, name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_failed_size_unknown_by = (params) => `Full or part unknown · made ${params.date} by ${params.name}`


/**
 * @param {{ made: NonNullable<unknown>, failed: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_failed_phone_size_unknown = (params) => `Refund made ${params.made} (full or part unknown) · failed ${params.failed}`


/**
 * @param {{ amount: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_failed_taken_line = (params) => `Taken from payees: ${params.amount}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_unknown_buyer = () => `Unknown buyer`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_unknown_item = () => `Unknown item`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_action_elsewhere = () => `Refunded another way`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_action_repay = () => `Re-pay payees`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_action_settle = () => `Settle`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_role_creator = () => `Creator`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_role_owner = () => `Organisation owner`


/**
 * @param {{ buyer: NonNullable<unknown>, amount: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_debt_from_refund = (params) => `${params.buyer} · refund of ${params.amount}`


/**
 * @param {{ buyer: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_debt_from_refund_plain = (params) => `${params.buyer} · a refund`


/**
 * @param {{ buyer: NonNullable<unknown>, status: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_debt_from_chargeback = (params) => `${params.buyer} · chargeback, ${params.status}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_debt_closes_if_won = () => `Closes by itself if the chargeback is won`


/**
 * @param {{ name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_debt_owes = (params) => `${params.name} owes`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_debt_unnamed = () => `An organisation with no owner yet`


/**
 * @param {{ name: NonNullable<unknown>, title: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_history_title = (params) => `How ${params.name}'s share of ${params.title} was taken back`


/**
 * @param {{ name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_history_title_plain = (params) => `How ${params.name}'s share was taken back`


/**
 * @param {{ amount: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_history_cause_refund = (params) => `Refund of ${params.amount}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_history_cause_refund_plain = () => `Refund`


/**
 * @param {{ amount: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_history_cause_dispute = (params) => `Chargeback of ${params.amount}`


/**
 * @param {{ opened: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_history_cause_dispute_opened = (params) => `Chargeback · opened ${params.opened}`


/**
 * @param {{ opened: NonNullable<unknown>, won: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_history_cause_dispute_won = (params) => `Chargeback · opened ${params.opened}, won ${params.won}`


/**
 * @param {{ opened: NonNullable<unknown>, lost: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_history_cause_dispute_lost = (params) => `Chargeback · opened ${params.opened}, lost ${params.lost}`


/**
 * @param {{ opened: NonNullable<unknown>, lost: NonNullable<unknown>, won: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_history_cause_dispute_lost_won = (params) => `Chargeback · opened ${params.opened}, lost ${params.lost}, won ${params.won}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_history_cause_dispute_plain = () => `Chargeback`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_history_taken = () => `Taken`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_history_taken_from_repay = () => `Taken from the re-pay payout`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_history_owed = () => `Owed`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_history_this_debt = () => `Owed · this debt`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_history_paid_back = () => `Paid back`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_history_not_taken = () => `Not taken`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_history_in_progress = () => `In progress`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_history_retrying = () => `Retrying`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_history_refused = () => `Refused`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_history_what_taken_refund = () => `Taken back from this share.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_history_what_taken_dispute = () => `Taken back while the chargeback was open.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_history_what_taken_dispute_being_paid_back = () => `Taken back while the chargeback was open. Being paid back.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_history_what_taken_from_repay = () => `Taken from the payout that paid this share back, before it went out.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_history_what_owed = () => `There was nothing left to take it from, so it is owed.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_history_what_paid_back = () => `Taken back, then paid back by a new payout.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_history_what_cancelled_paid_back = () => `Cancelled when the chargeback was lost, then paid back by a new payout.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_history_what_not_taken = () => `Never taken: the chargeback was won before it ran.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_history_what_in_progress = () => `Recorded, and not taken yet.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_history_what_retrying = () => `Stripe refused it; it is tried again.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_history_what_refused = () => `Stripe refused it on every try. A person decides.`


/**
 * @param {{ resolution: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_history_settled = (params) => `Settled: ${params.resolution}.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_resolution_creator_absorbed = () => `the payee paid it back`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_resolution_platform_absorbed = () => `the platform absorbed it`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_resolution_manually_reversed = () => `reversed by hand in Stripe`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_resolution_dispute_won = () => `the chargeback was won`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_resolution_refund_failed = () => `the refund failed`


/**
 * @param {{ resolution: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_resolution_other = (params) => `${params.resolution}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_note_label = () => `Note for the record`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_note_required = () => `Required.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_note_optional = () => `Optional.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_note_missing = () => `Write a note for the record first.`


/**
 * @param {{ buyer: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_elsewhere_title = (params) => `Mark ${params.buyer}'s refund as made another way?`


/**
 * @param {{ amount: NonNullable<unknown>, title: NonNullable<unknown>, date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_elsewhere_description = (params) => `Refund of ${params.amount} for ${params.title}, failed ${params.date}`


/**
 * @param {{ buyer: NonNullable<unknown>, amount: NonNullable<unknown>, taken: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_elsewhere_body = (params) => `Use this once ${params.buyer} has the ${params.amount} back outside Stripe, for example by bank transfer. The payees' ${params.taken} stays taken back. ${params.buyer} isn't emailed.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_elsewhere_submit = () => `Mark as refunded`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_elsewhere_late_win_warning = () => `Make any Stripe refund first: once this is marked, the charge can't be refunded through Stripe.`


/**
 * @param {{ buyer: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_repay_title = (params) => `Re-pay the payees for ${params.buyer}'s refund?`


/**
 * @param {{ buyer: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_repay_description = (params) => `${params.buyer} won't be refunded. The payees get back what this refund took.`


/**
 * @param {{ taken: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_repay_body = (params) => `The payees get back the ${params.taken} this refund took from them, as new payouts. The next payout run pays them, like any other. The platform fee's share stays with the platform.`


/**
 * @param {{ buyer: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_repay_access_lead = (params) => `${params.buyer} gets access back`


/**
 * @param {{ title: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_repay_access_body = (params) => `to ${params.title}, which the full refund had ended.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_repay_subscription = () => `A subscription this refund cancelled stays cancelled.`


/**
 * @param {{ amount: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_repay_submit = (params) => `Re-pay ${params.amount}`


/**
 * @param {{ name: NonNullable<unknown>, amount: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_debt_title = (params) => `Settle ${params.name}'s ${params.amount} debt`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_debt_what_happened = () => `What happened`


/**
 * @param {{ name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_debt_option_creator_absorbed = (params) => `${params.name} has paid it back`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_debt_option_creator_absorbed_hint = () => `For example from a later payout, or by bank transfer.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_debt_option_platform_absorbed = () => `The platform absorbs it`


/**
 * @param {{ name: NonNullable<unknown>, amount: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_debt_option_platform_absorbed_hint = (params) => `${params.name} keeps the ${params.amount}.`


/**
 * @param {{ name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_debt_option_platform_absorbed_dispute = (params) => `If the chargeback is won, nothing is paid back to ${params.name} for this.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_debt_option_manually_reversed = () => `Reversed by hand in Stripe`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_debt_option_manually_reversed_hint = () => `You reversed the transfer yourself in the Stripe Dashboard.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_debt_choose = () => `Choose what happened first.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_debt_submit = () => `Settle debt`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_settle_already = () => `This was already settled another way. The list is up to date now.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_settle_gone = () => `This is no longer in the queue. The list is up to date now.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_settle_waiting_lead = () => `This refund is waiting for the chargeback.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_settle_waiting = () => `Nothing was settled. If the chargeback is won, settle it here; if it's lost, the charge page shows what's still owed.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_settle_on_charge_lead = () => `Settle this on the charge page.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_settle_on_charge = () => `The buyer's chargeback was lost, so the bank has returned some or all of this payment to them: don't pay this refund's amount. The charge page shows what's still owed. Nothing was settled here, and the list is up to date now.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_settle_open_charge = () => `Open the charge`


/**
 * @param {{ amount: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_settle_exceeds_paid_lead = (params) => `Only ${params.amount} more can be paid back on this payment, so this wasn't settled.`


/**
 * @param {{ amount: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_settle_exceeds_paid = (params) => `Refund ${params.amount} on the charge page; that settles this one.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_settle_exceeds_paid_none = () => `Everything paid on this payment has already been paid back, so this wasn't settled.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_settle_awaits_late_win = () => `This refund is waiting for the late win's refund to finish, so nothing was settled.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_settle_awaits_payment_refund = () => `This refund is waiting for the payment's own refund, which includes it, so nothing was settled.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_settle_clawback_running = () => `This refund's clawback is still running. Try again later.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_settle_failed = () => `It couldn't be settled, and nothing changed. Try again.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_settle_session_ended = () => `Nothing was settled. Sign in again, then reload this page.`


/**
 * @param {{ buyer: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_settled_elsewhere = (params) => `${params.buyer}'s refund is marked as made another way.`


/**
 * @param {{ list: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_settled_repaid = (params) => `The payees are re-paid: ${params.list}. The next payout run pays them.`


/**
 * @param {{ name: NonNullable<unknown>, amount: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_settled_repaid_row = (params) => `${params.name} ${params.amount}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_repay_blocked_lead = () => `Re-paying would pay the payees twice.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_repay_blocked_chargeback = () => `This charge has a chargeback, and the payees' shares were taken for it too. Settle it by hand, or mark it refunded another way.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_repay_blocked_later_refunds = () => `A later refund of this charge took the payees' shares too. Settle it by hand, or mark it refunded another way.`


/**
 * @param {{ buyer: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_repay_access_unknown = (params) => `We couldn't check in advance whether ${params.buyer} gets access back. Re-paying checks again, and says what it did.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_repay_needs_person_lead = () => `This one needs settling by hand.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_repay_needs_person_body = () => `Part of what the refund took back can only be checked by a person in Stripe, so the payees can't be re-paid from here, and trying again won't help. Settle it by hand, or mark it refunded another way.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_repay_late_win_lead = () => `This refund pays back a buyer who paid twice, so the creators can't be re-paid for it.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_repay_late_win_body = () => `Refund the buyer another way, then mark it refunded another way.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_repay_unavailable_lead = () => `There's no access to give back: the item was no longer available.`


/**
 * @param {{ buyer: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_repay_duplicate_lead = (params) => `There's no access to give back: this was a second payment for something ${params.buyer} already has.`


/**
 * @param {{ buyer: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_repay_still_owed_body = (params) => `${params.buyer} is still owed this refund. Refund them another way.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_repay_blocked_payment_lead = () => `There's no access to give back: this payment was blocked.`


/**
 * @param {{ buyer: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_access_kept_partial = (params) => `A part refund never ended ${params.buyer}'s access, so there is none to give back.`


/**
 * @param {{ buyer: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_access_kept_not_refunded = (params) => `${params.buyer}'s purchase isn't marked refunded, so access stays as it is.`


/**
 * @param {{ buyer: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_access_kept_dispute = (params) => `${params.buyer} doesn't get access back: a chargeback on the payment holds it.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_access_kept_duplicate = () => `There is no access to give back: a duplicate payment never granted any.`


/**
 * @param {{ buyer: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_access_kept_rebought = (params) => `${params.buyer} has access already, through a newer purchase.`


/**
 * @param {{ buyer: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_access_kept_still_refunded = (params) => `${params.buyer} doesn't get access back: other refunds still cover the payment.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_access_kept_no_purchase = () => `Access isn't affected: this charge paid an invoice, not a purchase.`


/**
 * @param {{ buyer: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_access_kept_other = (params) => `${params.buyer}'s access stays as it is.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_repay_off_chargeback = () => `Re-pay is off: a chargeback took the payees' shares too. Settle it another way.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_repay_off_later_refunds = () => `Re-pay is off: a later refund took the payees' shares too. Settle it another way.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_repay_off_needs_person = () => `Re-pay is off: this one needs settling by hand.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_repay_off_late_win = () => `Re-pay is off: this refund pays back a buyer who paid twice. Settle it another way.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_repay_off_unavailable = () => `Re-pay is off: the item was no longer available, so the buyer is still owed this refund. Settle it another way.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_repay_off_duplicate = () => `Re-pay is off: this was a second payment for something the buyer already has, so they are still owed this refund. Settle it another way.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_repay_off_blocked_payment = () => `Re-pay is off: this payment was blocked, so the buyer is still owed this refund. Settle it another way.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_settled_repaid_none = () => `Settled. Nothing was left to re-pay.`


/**
 * @param {{ buyer: NonNullable<unknown>, title: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_settled_access = (params) => `${params.buyer} has access to ${params.title} again.`


/**
 * @param {{ name: NonNullable<unknown>, resolution: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_settled_debt = (params) => `${params.name}'s debt is settled: ${params.resolution}.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_chargeback_word_open = () => `open`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_chargeback_word_won = () => `won`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_chargeback_word_lost = () => `lost`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_chargeback_word_inquiry = () => `an inquiry`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_tab_owed = () => `Owed to creators`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_owed_intro = () => `A take-back reached Stripe after the failed refund was settled or the chargeback was won, so these payees lost money they were meant to keep. Re-pay writes a payout for what Stripe took, and the next payout run pays it.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_owed_empty_title = () => `Nothing owed to creators`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_owed_empty_body = () => `When a take-back reaches Stripe after its share was settled, what it took waits here to be paid back.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_tab_fees = () => `Fee notices`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_fees_intro = () => `A fee rise starts 30 days after everyone it affects has been told. These people's emails haven't gone through, so the rise is waiting for them. The 08:00 UTC run tries again every day; if you reach someone another way, mark them as told.`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_fees_subhead = (params) => `Not told yet · ${params.count}`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_fees_subhead_rises = (params) => `Fee rises · ${params.count}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_fees_col_since = () => `Waiting since`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_fees_col_who = () => `Who`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_fees_col_rise = () => `Fee rise`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_fees_joined_later = () => `Joined later`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_fees_action_mark = () => `Told another way`


/**
 * @param {{ roles: NonNullable<unknown>, date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_fees_waiting_since_line = (params) => `${params.roles} · waiting since ${params.date}`


/**
 * @param {{ time: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_fees_when_today = (params) => `today at ${params.time}`


/**
 * @param {{ time: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_fees_when_tomorrow = (params) => `tomorrow at ${params.time}`


/**
 * @param {{ date: NonNullable<unknown>, time: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_fees_when_on = (params) => `on ${params.date} at ${params.time}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_fees_value_platform = () => `Codex's fee`


/**
 * @param {{ org: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_fees_value_org = (params) => `${params.org}'s share`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_fees_value_org_default = () => `Organisations' share`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_fees_value_min_fee = () => `Minimum fee`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_fees_value_min_transfer = () => `Minimum transfer`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_fees_context_one_off = () => `(one-off sales)`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_fees_context_subscription = () => `(subscription payments)`


/**
 * @param {{ label: NonNullable<unknown>, from: NonNullable<unknown>, to: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_fees_title_each_sale = (params) => `${params.label}: ${params.from} → ${params.to} of each sale`


/**
 * @param {{ label: NonNullable<unknown>, from: NonNullable<unknown>, to: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_fees_title_line = (params) => `${params.label}: ${params.from} → ${params.to}`


/**
 * @param {{ label: NonNullable<unknown>, from: NonNullable<unknown>, to: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_fees_short_line = (params) => `${params.label} ${params.from} → ${params.to}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_fees_whom_platform = () => `Everyone without their own fee setting`


/**
 * @param {{ org: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_fees_whom_org = (params) => `${params.org}, everyone without their own fee setting`


/**
 * @param {{ creator: NonNullable<unknown>, org: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_fees_whom_creator = (params) => `${params.creator} in ${params.org}`


/**
 * @param {{ when: NonNullable<unknown>, name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_fees_saved_by = (params) => `saved ${params.when} by ${params.name}`


/**
 * @param {{ when: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_fees_saved = (params) => `saved ${params.when}`


/**
 * @param {{ date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_fees_badge_starts = (params) => `Starts ${params.date}`


/**
 * @param {{ date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_fees_badge_first_emails = (params) => `First emails ${params.date}`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_fees_badge_waiting = (params) => `Waiting for ${params.count}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_fees_fact_told = () => `Told`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_fees_fact_joined = () => `Joined since`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_fees_fact_starts = () => `Starts`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_fees_told_nobody_yet = () => `Nobody yet`


/**
 * @param {{ time: NonNullable<unknown>, date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_fees_first_emails_at = (params) => `The first emails go at ${params.time} on ${params.date}`


/**
 * @param {{ told: NonNullable<unknown>, listed: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_fees_told_of = (params) => `${params.told} of ${params.listed}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_fees_told_everyone_listed = () => `everyone on the first list`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_fees_told_by_email = (params) => `${params.count} by email`


/**
 * @param {{ count: NonNullable<unknown>, date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_fees_told_by_email_on = (params) => `${params.count} by email on ${params.date}`


/**
 * @param {{ name: NonNullable<unknown>, by: NonNullable<unknown>, date: NonNullable<unknown>, time: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_fees_told_another_way_by = (params) => `${params.name} told another way by ${params.by}, ${params.date} ${params.time}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_fees_joined_nobody = () => `Nobody yet`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_fees_joined_told = (params) => `${params.count}, told by email`


/**
 * @param {{ count: NonNullable<unknown>, told: NonNullable<unknown>, waiting: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_fees_joined_some_waiting = (params) => `${params.count}: ${params.told} told by email, ${params.waiting} waiting`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_fees_starts_once_told = () => `Once everyone is told. If the last person is told today:`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_fees_starts_midnight = () => `, 00:00 UK`


/**
 * @param {{ told: NonNullable<unknown>, end: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_fees_starts_told_by = (params) => `Everyone was told by ${params.told}; the 30 days end on ${params.end}`


/**
 * @param {{ date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_fees_starts_set_on = (params) => `Set on ${params.date}; a joiner can't move it`


/**
 * @param {{ orgs: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_fees_role_creator = (params) => `Creator · ${params.orgs}`


/**
 * @param {{ orgs: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_fees_role_owner = (params) => `Owner · ${params.orgs}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_fees_role_orgless = () => `own sales`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_fees_rise_unknown = () => `A fee rise`


/**
 * @param {{ date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_fees_rise_starts = (params) => `starts ${params.date}`


/**
 * @param {{ date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_fees_rise_saved = (params) => `saved ${params.date}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_fees_what_refused = () => `The mail service refused the email: the address doesn't accept mail.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_fees_what_unknown = () => `No answer from the mail service, so it may have gone.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_fees_what_no_address = () => `We couldn't find an email address for this account.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_fees_what_skipped = () => `The mail service skipped it: this address has bounced before.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_fees_no_address_on_file = () => `no address on file`


/**
 * @param {{ date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_fees_tried_once = (params) => `tried ${params.date}`


/**
 * @param {{ first: NonNullable<unknown>, last: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_fees_tried_twice = (params) => `tried ${params.first} and ${params.last}`


/**
 * @param {{ count: NonNullable<unknown>, date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_fees_tried_times = (params) => `tried ${params.count} times since ${params.date}`


/**
 * @param {{ when: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_fees_tries_again = (params) => `tries again ${params.when}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_fees_unknown_next_today = () => `today's run checks our email log first and sends again only if it finds nothing`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_fees_unknown_next_tomorrow = () => `tomorrow's run checks our email log first and sends again only if it finds nothing`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_fees_unknown_next_later = () => `the next run checks our email log first and sends again only if it finds nothing`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_fees_joiner_holds_nothing = () => `joined after the first emails, so this doesn't hold the date`


/**
 * @param {{ date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_fees_joiner_joined = (params) => `joined ${params.date}, so this doesn't hold the date`


/**
 * @param {{ name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_fees_mark_title = (params) => `Mark ${params.name} as told?`


/**
 * @param {{ rise: NonNullable<unknown>, date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_fees_mark_description = (params) => `${params.rise} · saved ${params.date}`


/**
 * @param {{ name: NonNullable<unknown>, when: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_fees_mark_counts = (params) => `Use this when you've told ${params.name} about the rise another way, for example on the phone. It counts as their notice from now, ${params.when}.`


/**
 * @param {{ date: NonNullable<unknown>, time: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_fees_mark_when = (params) => `${params.date} at ${params.time}`


/**
 * @param {{ name: NonNullable<unknown>, date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_fees_mark_last = (params) => `${params.name} is the last person this rise is waiting for, so it will start no sooner than ${params.date}.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_fees_mark_others_one = () => `The rise is still waiting for 1 other person.`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_fees_mark_others = (params) => `The rise is still waiting for ${params.count} other people.`


/**
 * @param {{ name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_fees_mark_joiner = (params) => `${params.name} joined after the first emails, so this doesn't change the date.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_fees_note_label = () => `How did you tell them?`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_fees_note_hint = () => `Required. Kept with the record.`


/**
 * @param {{ date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_fees_mark_placeholder = (params) => `For example: phoned on ${params.date} and read out the change`


/**
 * @param {{ name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_fees_mark_submit = (params) => `Mark ${params.name} as told`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_fees_mark_failed_lead = () => `We couldn't save that, so nothing has changed.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_fees_mark_failed = () => `Try again in a moment; your note is kept.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_fees_try_again = () => `Try again`


/**
 * @param {{ name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_fees_marked_lead = (params) => `${params.name} is marked as told.`


/**
 * @param {{ date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_fees_marked_dated = (params) => `This rise already has its start date: ${params.date}.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_fees_marked_dated_next_run = () => `Nobody on the list is waiting now, so the next 08:00 UTC run sets the rise's start date.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_fees_marked_waiting_one = () => `The rise is still waiting for 1 more person.`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_fees_marked_waiting = (params) => `The rise is still waiting for ${params.count} more people.`


/**
 * @param {{ time: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_fees_refused_cancelled_lead = (params) => `Nothing to mark: this rise was cancelled at ${params.time},`


/**
 * @param {{ when: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_fees_refused_cancelled = (params) => `so nobody needs telling. Everyone who was told about it is emailed that it's off at ${params.when}.`


/**
 * @param {{ time: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_fees_off_today = (params) => `${params.time} today`


/**
 * @param {{ time: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_fees_off_tomorrow = (params) => `${params.time} tomorrow`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_fees_refused_not_waiting = () => `Nothing to mark: this fee rise has started, or was cancelled or replaced.`


/**
 * @param {{ name: NonNullable<unknown>, time: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_fees_refused_already_marked = (params) => `${params.name} was already marked as told at ${params.time}.`


/**
 * @param {{ name: NonNullable<unknown>, by: NonNullable<unknown>, time: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_fees_refused_already_marked_by = (params) => `${params.name} was already marked as told by ${params.by} at ${params.time}.`


/**
 * @param {{ name: NonNullable<unknown>, time: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_fees_refused_already_sent = (params) => `${params.name}'s email went through at ${params.time}.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_fees_refused_already_told = () => `This person has already been told.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_fees_refused_not_needed = () => `This person is no longer paid less, so no notice is needed.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_fees_empty_rise_title = () => `Nobody is waiting for this rise`


/**
 * @param {{ date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_fees_empty_rise_body = (params) => `Everyone it affects has been told. Anyone who joins before ${params.date} is emailed on their first morning.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_fees_empty_waiting_title = () => `No emails have failed`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_fees_empty_waiting_body = () => `The rise is waiting for the 08:00 UTC run to email everyone it affects.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_fees_empty_title = () => `No fee notices waiting`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_fees_empty_body = () => `When a fee-rise email can't be delivered, the person waits here, because the rise can't start until everyone is told.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_tab_moves = () => `Price moves`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_moves_intro = () => `We couldn't move these subscribers to a new price, so each one is still on their old price. The hourly run has tried each three times. Retry queues another round for the next run; nobody moves until their email has gone through.`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_moves_subhead_stopped = (params) => `Stopped price changes · ${params.count}`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_moves_subhead_held = (params) => `Held · ${params.count}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_moves_col_since = () => `Held since`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_moves_col_subscriber = () => `Subscriber`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_moves_col_move = () => `Price move`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_moves_col_why = () => `Why it's held`


/**
 * @param {{ place: NonNullable<unknown>, date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_moves_held_since_line = (params) => `${params.place} · held since ${params.date}`


/**
 * @param {{ name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_moves_plan_monthly = (params) => `${params.name}, monthly`


/**
 * @param {{ name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_moves_plan_annual = (params) => `${params.name}, annual`


/**
 * @param {{ from: NonNullable<unknown>, to: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_moves_amounts = (params) => `${params.from} → ${params.to}`


/**
 * @param {{ amount: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_moves_per_month = (params) => `${params.amount}/mo`


/**
 * @param {{ amount: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_moves_per_year = (params) => `${params.amount}/yr`


/**
 * @param {{ org: NonNullable<unknown>, plan: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_moves_place = (params) => `${params.org} · ${params.plan}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_moves_no_address_on_file = () => `no address on file`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_moves_tried_times = (params) => `Tried ${params.count} times`


/**
 * @param {{ count: NonNullable<unknown>, date: NonNullable<unknown>, time: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_moves_tried_last = (params) => `Tried ${params.count} times, last on ${params.date} at ${params.time}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_moves_why_refused = () => `The email was refused: the address doesn't accept mail.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_moves_why_unknown = () => `We couldn't tell whether the email went, and our email log has no record of it.`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_moves_why_unknown_sub = (params) => `Tried ${params.count} times, checking the log first each time`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_moves_why_no_address = () => `We couldn't find an email address for this account.`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_moves_why_no_address_sub = (params) => `Tried ${params.count} times · add an address to the account, then retry`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_moves_why_skipped = () => `The mail service skipped it: this address has bounced before.`


/**
 * @param {{ date: NonNullable<unknown>, time: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_moves_why_move_refused = (params) => `Emailed on ${params.date} at ${params.time}, then Stripe refused the move.`


/**
 * @param {{ date: NonNullable<unknown>, time: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_moves_why_move_unknown = (params) => `Emailed on ${params.date} at ${params.time}; we couldn't tell whether Stripe made the move, and Stripe still shows the old price.`


/**
 * @param {{ date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_moves_told_date = (params) => `They were told ${params.date}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_moves_stripe_said = () => `Stripe:`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_moves_checked_stripe = (params) => `checked Stripe ${params.count} times`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_moves_why_read_failed = () => `We couldn't read their subscription from Stripe.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_moves_why_same_amount = () => `Their new price is the same amount, so no email was needed, but Stripe refused the change.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_moves_why_other = () => `We couldn't move them to the new price.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_moves_why_ended = () => `Their subscription has ended, so there is nothing to move.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_moves_why_ended_sub = () => `Close it as not needed.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_moves_why_refused_again = () => `The email was refused again: the address doesn't accept mail.`


/**
 * @param {{ name: NonNullable<unknown>, date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_moves_retried_by = (params) => `Retried by ${params.name} on ${params.date}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_moves_refused_again_hint = () => `retrying won't fix this address: reach them another way, then Close…`


/**
 * @param {{ time: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_moves_queued = (params) => `Queued for ${params.time}`


/**
 * @param {{ time: NonNullable<unknown>, name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_moves_queued_by = (params) => `Queued for ${params.time} · ${params.name}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_moves_waits_dispute = () => `Waits while a chargeback is open`


/**
 * @param {{ name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_moves_waits_dispute_by = (params) => `Waits while a chargeback is open · ${params.name}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_moves_action_retry = () => `Retry`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_moves_action_retry_move = () => `Retry the move`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_moves_action_close = () => `Close…`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_moves_action_restart = () => `Restart`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_moves_action_failed = () => `It couldn't be queued, and nothing changed. Try again in a moment.`


/**
 * @param {{ name: NonNullable<unknown>, time: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_moves_retried_lead = (params) => `${params.name} is queued for the ${params.time} run.`


/**
 * @param {{ time: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_moves_retried = (params) => `It emails them again and, once the email goes through, schedules their move for their first renewal at least 30 days after it. Come back after ${params.time} to see how it went.`


/**
 * @param {{ name: NonNullable<unknown>, time: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_moves_retried_move_lead = (params) => `${params.name}'s move is queued for the ${params.time} run.`


/**
 * @param {{ date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_moves_retried_move = (params) => `No new email: Stripe is asked again to move them on ${params.date}, the date they were told. If that renewal has passed by then, they move at the next one.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_moves_retried_move_undated = () => `No new email: Stripe is asked again to move them on the date they were told. If that renewal has passed by then, they move at the next one.`


/**
 * @param {{ name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_moves_nothing_to_retry = (params) => `Nothing to retry for ${params.name}.`


/**
 * @param {{ name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_moves_nothing_to_close = (params) => `Nothing to close for ${params.name}.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_moves_not_held = () => `There is nothing to do for this one.`


/**
 * @param {{ plan: NonNullable<unknown>, date: NonNullable<unknown>, time: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_moves_not_held_superseded_at = (params) => `A newer price for ${params.plan} replaced this one on ${params.date} at ${params.time}, so they are emailed about that instead.`


/**
 * @param {{ plan: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_moves_not_held_superseded = (params) => `A newer price for ${params.plan} replaced this one, so they are emailed about that instead.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_moves_not_held_on_price = () => `They are already on the new price.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_moves_not_held_scheduled = () => `Their move is already scheduled: the hourly run got there first.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_moves_not_held_moving_away = () => `They are moving to another plan, so this price no longer applies to them.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_moves_not_held_other_interval = () => `They now pay on another billing interval, so this price no longer applies to them.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_moves_not_held_no_items = () => `The run found nothing on their subscription to move.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_moves_not_held_ended_first = () => `Their subscription ended before the run reached them, so there is nothing to move.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_moves_not_held_skipped = () => `The hourly run set this one aside, so there is nothing to move.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_moves_not_held_ended = () => `Their subscription has ended, so there is nothing to move. Close it as not needed.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_moves_not_held_closed_by_hand = () => `This one is already closed: moved by hand.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_moves_not_held_closed_not_needed = () => `This one is already closed: no move needed.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_moves_not_held_closed_retried = () => `This one is already closed: moved after a retry.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_moves_not_held_closed = () => `This one is already closed.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_moves_not_held_queued = () => `This one is already queued for the next run.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_moves_not_held_queued_close = () => `This one is queued for the next run. If the run holds it again, close it then.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_moves_not_held_in_progress = () => `The hourly run is still working on this one: it isn't held.`


/**
 * @param {{ name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_moves_close_title = (params) => `Close ${params.name}'s held move?`


/**
 * @param {{ name: NonNullable<unknown>, price: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_moves_close_body = (params) => `Closing takes ${params.name} off this list. It doesn't move them: they stay on ${params.price} unless you've changed it yourself.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_moves_close_legend = () => `Why are you closing it?`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_moves_close_by_hand = () => `I told them and moved them by hand in Stripe`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_moves_close_by_hand_hint = () => `Only after they have been told the new price and date.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_moves_close_not_needed = () => `No move is needed`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_moves_close_not_needed_hint = () => `They have cancelled, been refunded, or the move was replaced.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_moves_close_choose = () => `Choose why you're closing it.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_moves_close_note_label = () => `Note for the record`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_moves_close_submit = () => `Close it`


/**
 * @param {{ name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_moves_closed_lead = (params) => `${params.name}'s held move is closed`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_moves_closed_by_hand = () => `as moved by hand.`


/**
 * @param {{ price: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_moves_closed_not_needed = (params) => `as no move needed. They stay on ${params.price}.`


/**
 * @param {{ place: NonNullable<unknown>, amounts: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_moves_stopped_title = (params) => `Stopped: ${params.place} · ${params.amounts}`


/**
 * @param {{ when: NonNullable<unknown>, name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_moves_stopped_saved_by = (params) => `Saved ${params.when} by ${params.name}`


/**
 * @param {{ when: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_moves_stopped_saved = (params) => `Saved ${params.when}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_moves_badge_stopped = () => `Stopped`


/**
 * @param {{ time: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_moves_badge_restarts = (params) => `Restarts at ${params.time}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_moves_fact_what = () => `What happened`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_moves_fact_waiting = () => `Waiting`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_moves_fact_next = () => `Next`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_moves_stopped_template_missing = () => `Every email in the first batch was refused (the email template wasn't found), so the run stopped this change. Nobody was emailed and nobody was moved.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_moves_stopped_worker_auth = () => `Every email in the first batch was refused (401: our email service didn't accept the run's key), so the run stopped this change. Nobody was emailed and nobody was moved.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_moves_stopped_notice_refused = () => `Every email in the first batch was refused by our email service, so the run stopped this change. Nobody was emailed and nobody was moved.`


/**
 * @param {{ run: NonNullable<unknown>, date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_moves_stopped_run = (params) => `${params.run} run, ${params.date} · error`


/**
 * @param {{ count: NonNullable<unknown>, price: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_moves_stopped_waiting = (params) => `${params.count} subscribers, all on ${params.price}`


/**
 * @param {{ price: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_moves_stopped_waiting_one = (params) => `1 subscriber, on ${params.price}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_moves_stopped_next = () => `Fix the cause, then restart. The run carries on from where it stopped.`


/**
 * @param {{ name: NonNullable<unknown>, time: NonNullable<unknown>, run: NonNullable<unknown>, perRun: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_moves_stopped_next_restarted = (params) => `Restarted by ${params.name} at ${params.time}. The ${params.run} run carries on, about ${params.perRun} an hour.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_moves_restarted_lead = () => `Restarted.`


/**
 * @param {{ time: NonNullable<unknown>, org: NonNullable<unknown>, count: NonNullable<unknown>, plan: NonNullable<unknown>, perRun: NonNullable<unknown>, saver: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_moves_restarted = (params) => `The ${params.time} run starts emailing ${params.org}'s ${params.count} ${params.plan} subscribers again, about ${params.perRun} an hour, and ${params.saver} shows the progress.`


/**
 * @param {{ name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_moves_restarted_note_of = (params) => `${params.name}'s Studio note`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_moves_restarted_note_org = () => `the organisation's Studio note`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_moves_not_stopped = () => `This price change isn't stopped.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_moves_not_stopped_running = () => `This price change is running: the hourly run is already emailing its subscribers.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_moves_not_stopped_done = () => `This price change has finished: there is nothing to restart.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_moves_not_stopped_superseded = () => `A newer price replaced this one, so there is nothing to restart.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_moves_empty_title = () => `No held price moves`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_queue_moves_empty_body = () => `When a subscriber can't be emailed about a new price, or Stripe refuses their move, they wait here after three automatic tries. They stay on their old price meanwhile.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_col_found = () => `Found`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_col_who_is_owed = () => `Who is owed`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_col_owed = () => `Owed`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_col_what_happened = () => `What happened`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_col_oldest = () => `Oldest`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_col_stripe_balance = () => `Stripe balance`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_col_back_so_far = () => `Back so far`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_col_where_it_stands = () => `Where it stands`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_owed_if_taken = () => `If Stripe took it`


/**
 * @param {{ amount: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_owed_if_taken_phone = (params) => `${params.amount} if taken`


/**
 * @param {{ name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_owed_is_owed = (params) => `${params.name} is owed`


/**
 * @param {{ role: NonNullable<unknown>, date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_owed_found_line = (params) => `${params.role} · found ${params.date}`


/**
 * @param {{ date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_owed_found_line_plain = (params) => `Found ${params.date}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_owed_what_landed_refund = () => `A take-back reached Stripe after the failed refund was settled`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_owed_what_landed_dispute = () => `A take-back reached Stripe after the chargeback was won`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_owed_what_landed_debt = () => `A take-back reached Stripe after this share had become a debt`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_owed_what_landed_done = () => `A take-back reached Stripe after this share had been paid back`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_owed_what_cancelled_refund = () => `The unpaid share was cancelled after the failed refund was settled`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_owed_what_cancelled_dispute = () => `The unpaid share was cancelled after the chargeback was won`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_owed_what_cancelled_note = () => `No take-back in Stripe: the payout was cancelled before it was made`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_owed_what_unverified = () => `Stripe couldn't be asked whether a take-back went through`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_owed_what_unverified_note = () => `Needs a check: nothing is owed until Stripe says it took the money`


/**
 * @param {{ name: NonNullable<unknown>, amount: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_owed_debt_open = (params) => `${params.name}'s ${params.amount} debt for this share is still open`


/**
 * @param {{ resolution: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_owed_debt_closed = (params) => `That debt was already settled: ${params.resolution}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_owed_settle_by_hand = () => `Another path already paid this share back, so Re-pay is off. Settle it by hand in Stripe, then mark it not owed.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_owed_action_count = () => `Count against this debt`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_owed_action_check = () => `Check Stripe again`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_owed_action_not_owed = () => `Not owed`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_credit_after_refund = () => `after the failed refund was settled`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_credit_after_dispute = () => `after the chargeback was won`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_credit_after_debt = () => `after this share had become a debt, and that debt was already settled`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_credit_after_done = () => `after this share had been paid back`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_credit_after_settled = () => `after it was settled`


/**
 * @param {{ name: NonNullable<unknown>, amount: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_credit_repay_title = (params) => `Re-pay ${params.name} ${params.amount}?`


/**
 * @param {{ amount: NonNullable<unknown>, name: NonNullable<unknown>, after: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_credit_repay_taken = (params) => `Stripe took ${params.amount} from ${params.name} ${params.after}, so it was theirs to keep.`


/**
 * @param {{ name: NonNullable<unknown>, amount: NonNullable<unknown>, after: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_credit_repay_cancelled = (params) => `${params.name}'s unpaid share of ${params.amount} was cancelled ${params.after}, so ${params.name} never got it.`


/**
 * @param {{ amount: NonNullable<unknown>, name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_credit_repay_writes = (params) => `This writes a payout of ${params.amount} for ${params.name}, and the next payout run pays it, like any other.`


/**
 * @param {{ amount: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_credit_repay_ref = (params) => `${params.amount} is what Stripe took:`


/**
 * @param {{ amount: NonNullable<unknown>, name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_credit_repay_submit = (params) => `Re-pay ${params.amount} to ${params.name}`


/**
 * @param {{ name: NonNullable<unknown>, amount: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_credit_count_title = (params) => `Count it against ${params.name}'s ${params.amount} debt?`


/**
 * @param {{ amount: NonNullable<unknown>, name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_credit_count_body = (params) => `Stripe took ${params.amount} from ${params.name} after this share had become a debt, so the take-back paid that debt. The debt is settled as paid back, and nothing is re-paid.`


/**
 * @param {{ name: NonNullable<unknown>, amount: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_credit_not_owed_title = (params) => `Mark ${params.name}'s ${params.amount} as not owed?`


/**
 * @param {{ name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_credit_not_owed_body = (params) => `Use this once you've checked in Stripe that ${params.name} isn't out of pocket, for example because the money was paid back another way. Nothing is paid, and it leaves the queue.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_credit_not_owed_submit = () => `Mark as not owed`


/**
 * @param {{ name: NonNullable<unknown>, amount: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_credit_repaid = (params) => `${params.name} is re-paid ${params.amount}. The next payout run pays it.`


/**
 * @param {{ name: NonNullable<unknown>, amount: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_credit_counted = (params) => `${params.name}'s ${params.amount} debt is settled: the take-back paid it. Nothing was re-paid.`


/**
 * @param {{ name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_credit_not_owed_done = (params) => `Marked as not owed to ${params.name}.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_credit_changed = () => `This changed since the list loaded, so nothing was done. The list is up to date now: check what it offers.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_credit_settle_by_hand = () => `Another path already paid this share back, so it can't be re-paid from here. Settle it by hand in Stripe, then mark it not owed.`


/**
 * @param {{ amount: NonNullable<unknown>, name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_credit_check_owed = (params) => `Stripe confirms it: ${params.amount} was taken from ${params.name}. It is owed now, so Re-pay is on.`


/**
 * @param {{ amount: NonNullable<unknown>, name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_credit_check_owed_count = (params) => `Stripe confirms it: ${params.amount} was taken from ${params.name}. It is owed now, and it can be counted against its debt.`


/**
 * @param {{ name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_credit_check_not_owed = (params) => `Stripe shows nothing was taken from ${params.name}, so nothing is owed.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_credit_check_unknown_lead = () => `Stripe couldn't be asked just now.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_credit_check_unknown_body = () => `Nothing changed. Try again in a moment.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_credit_check_failed = () => `The check didn't run, and nothing changed. Try again in a moment.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_debts_state_recovering = () => `Recovering`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_debts_state_to_invoice = () => `To invoice`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_debts_state_needs_settling = () => `Settle by hand`


/**
 * @param {{ date: NonNullable<unknown>, left: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_debts_clock_writes_off = (params) => `£50 or less: written off on ${params.date} if not back by then (${params.left})`


/**
 * @param {{ date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_debts_clock_writes_off_due = (params) => `£50 or less: Stripe writes it off on ${params.date}`


/**
 * @param {{ date: NonNullable<unknown>, left: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_debts_clock_invoice = (params) => `Over £50: invoiced on ${params.date} if still over £50 then (${params.left})`


/**
 * @param {{ date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_debts_clock_invoice_due = (params) => `Over £50 after 90 days: to invoice since ${params.date}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_debts_clock_refused = () => `The platform holds it until you settle it`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_days_in = (params) => `in ${params.count} days`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_days_in_one = () => `in 1 day`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_debts_balance_paused = () => `Bank payouts paused`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_debts_balance_refused = () => `Stripe refused the take-back`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_debts_balance_unread = () => `Couldn't read Stripe just now`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_debts_as_recorded = () => `As recorded`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_debts_back_unknown = () => `—`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_debts_show = () => `Show debts`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_debts_hide = () => `Hide debts`


/**
 * @param {{ name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_debts_person_title = (params) => `${params.name}'s debts`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_debts_held_stripe = () => `Held by Stripe`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_debts_held_platform = () => `Held by the platform`


/**
 * @param {{ date: NonNullable<unknown>, amount: NonNullable<unknown>, name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_debts_held_what_dispute = (params) => `Taken ${params.date}. The chargeback took back ${params.amount} of ${params.name}'s share from their Stripe balance. Stripe takes what it left owed from new earnings by itself.`


/**
 * @param {{ date: NonNullable<unknown>, amount: NonNullable<unknown>, name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_debts_held_what_refund = (params) => `Taken ${params.date}. The refund took back ${params.amount} of ${params.name}'s share from their Stripe balance. Stripe takes what it left owed from new earnings by itself.`


/**
 * @param {{ date: NonNullable<unknown>, why: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_debts_recorded_what = (params) => `Recorded ${params.date}. ${params.why}, so the platform holds this debt.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_debts_paid_by_take_back = () => `A later take-back has paid it:`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_debts_count_link = () => `count it in Owed to creators`


/**
 * @param {{ role: NonNullable<unknown>, date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_debts_phone_line = (params) => `${params.role} · oldest ${params.date}`


/**
 * @param {{ amount: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_debts_phone_balance = (params) => `Stripe balance ${params.amount}`


/**
 * @param {{ balance: NonNullable<unknown>, back: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_debts_phone_back = (params) => `${params.balance} · back so far ${params.back}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_history_taken_after_settled = () => `Taken after it was settled`


/**
 * @param {{ amount: NonNullable<unknown>, name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_history_what_taken_after_settled = (params) => `Taken after it was settled. ${params.amount} owed back to ${params.name}.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_history_what_repaid_late = () => `Taken after it was settled, then paid back by a new payout.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_history_what_repaid_late_waiting = () => `Taken after it was settled, then paid back by a new payout, waiting for the next run.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_history_needs_check = () => `A later take-back may have reached Stripe: it waits in Owed to creators for a check.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_history_system_badge = () => `Settled by the system`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_history_system_lead = () => `Settled by the system:`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_history_system_took_share_refund = () => `the take-back had stopped part-way. Only this refund could have cancelled the unpaid payout, and Stripe shows no money left with the payee for it, so it counts as taken.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_history_system_took_share_dispute = () => `the take-back had stopped part-way. Only this chargeback could have cancelled the unpaid payout, and Stripe shows no money left with the payee for it, so it counts as taken.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_history_system_payee_kept = () => `the take-back had stopped part-way, and a transfer had already gone out to the payee, who kept it. Nothing was taken back.`


/**
 * @param {{ amount: NonNullable<unknown>, name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_owed_back = (params) => `${params.amount} owed back to ${params.name}`


/**
 * @param {{ name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_settled_system_one = (params) => `${params.name}'s take-back had stopped part-way, so the system settled it first: the charge's history says how.`


/**
 * @param {{ names: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_settled_system_many = (params) => `The take-backs of ${params.names} had stopped part-way, so the system settled them first: the charge's history says how.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_settled_system_plain = () => `A take-back had stopped part-way, so the system settled it first: the charge's history says how.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_settled_system_some = () => `Some take-backs had stopped part-way, so the system settled them first: the charge's history says how.`


/**
 * @param {{ name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_settled_kept_one = (params) => `${params.name} had kept a transfer for their share, so nothing was paid back for it. Reconcile it by hand: the charge's history says how.`


/**
 * @param {{ names: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_settled_kept_many = (params) => `${params.names} had kept transfers for their shares, so nothing was paid back for them. Reconcile them by hand: the charge's history says how.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_settled_kept_plain = () => `A payee had kept a transfer for their share, so nothing was paid back for it. Reconcile it by hand: the charge's history says how.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_settled_kept_some = () => `Some payees had kept transfers for their shares, so nothing was paid back for them. Reconcile them by hand: the charge's history says how.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_owed_if_owed = () => `If it is owed`


/**
 * @param {{ amount: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_owed_if_owed_phone = (params) => `${params.amount} if owed`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_owed_what_needs_person = () => `The ledger can't tell whether this take-back cancelled the share`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_owed_what_needs_person_note = () => `Check in Stripe, then decide: Re-pay or Not owed, with a note of what you saw`


/**
 * @param {{ name: NonNullable<unknown>, amount: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_credit_decide_body = (params) => `The ledger can't tell whether this take-back cancelled ${params.name}'s share of ${params.amount}. Check in Stripe first: if the share was cancelled and ${params.name} never got it, re-pay it.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_credit_note_label_decide = () => `What you saw in Stripe`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_credit_check_needs_person = () => `Stripe wasn't asked: the ledger can't tell which take-back this was. Check in Stripe, then decide.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_history_needs_person = () => `The ledger can't tell whether a later take-back cancelled this share: it waits in Owed to creators for a person to decide.`


/**
 * @param {{ amount: NonNullable<unknown>, date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_debts_collected = (params) => `Stripe collected ${params.amount} from the platform on ${params.date}. It's still owed: invoice them when invoices ship.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const support_credit_sibling_unfinished = () => `Another take-back on this sale is still running. Try again once it has finished.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const fee_note_sales_owner = () => `each sale`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const fee_note_sales_owner_one_off = () => `each one-off sale`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const fee_note_sales_owner_subscription = () => `each subscription payment`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const fee_note_sales_creator = () => `your sales`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const fee_note_sales_creator_one_off = () => `your one-off sales`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const fee_note_sales_creator_subscription = () => `your subscription payments`


/**
 * @param {{ sales: NonNullable<unknown>, org: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const fee_note_sales_in_org = (params) => `${params.sales} in ${params.org}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const fee_note_sales_orgless = () => `your own sales`


/**
 * @param {{ from: NonNullable<unknown>, to: NonNullable<unknown>, sales: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const fee_note_clause_platform_owner_rises = (params) => `Codex's fee rises from ${params.from} to ${params.to} of ${params.sales}`


/**
 * @param {{ from: NonNullable<unknown>, to: NonNullable<unknown>, sales: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const fee_note_clause_platform_owner_falls = (params) => `Codex's fee falls from ${params.from} to ${params.to} of ${params.sales}`


/**
 * @param {{ sales: NonNullable<unknown>, from: NonNullable<unknown>, to: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const fee_note_clause_platform_creator_rises = (params) => `Codex's fee on ${params.sales} rises from ${params.from} to ${params.to}`


/**
 * @param {{ sales: NonNullable<unknown>, from: NonNullable<unknown>, to: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const fee_note_clause_platform_creator_falls = (params) => `Codex's fee on ${params.sales} falls from ${params.from} to ${params.to}`


/**
 * @param {{ from: NonNullable<unknown>, to: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const fee_note_clause_min_fee_rises = (params) => `the minimum fee rises from ${params.from} to ${params.to}`


/**
 * @param {{ from: NonNullable<unknown>, to: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const fee_note_clause_min_fee_falls = (params) => `the minimum fee falls from ${params.from} to ${params.to}`


/**
 * @param {{ sales: NonNullable<unknown>, from: NonNullable<unknown>, to: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const fee_note_clause_min_fee_on_rises = (params) => `the minimum fee on ${params.sales} rises from ${params.from} to ${params.to}`


/**
 * @param {{ sales: NonNullable<unknown>, from: NonNullable<unknown>, to: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const fee_note_clause_min_fee_on_falls = (params) => `the minimum fee on ${params.sales} falls from ${params.from} to ${params.to}`


/**
 * @param {{ org: NonNullable<unknown>, sales: NonNullable<unknown>, from: NonNullable<unknown>, to: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const fee_note_clause_org_owner_rises = (params) => `${params.org}'s share of ${params.sales} rises from ${params.from} to ${params.to} of what's left after Codex's fee`


/**
 * @param {{ org: NonNullable<unknown>, sales: NonNullable<unknown>, from: NonNullable<unknown>, to: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const fee_note_clause_org_owner_falls = (params) => `${params.org}'s share of ${params.sales} falls from ${params.from} to ${params.to} of what's left after Codex's fee`


/**
 * @param {{ org: NonNullable<unknown>, sales: NonNullable<unknown>, from: NonNullable<unknown>, to: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const fee_note_clause_org_creator_rises = (params) => `${params.org}'s share of ${params.sales} there rises from ${params.from} to ${params.to} of what's left after Codex's fee, on sales not covered by a revenue-share agreement`


/**
 * @param {{ org: NonNullable<unknown>, sales: NonNullable<unknown>, from: NonNullable<unknown>, to: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const fee_note_clause_org_creator_falls = (params) => `${params.org}'s share of ${params.sales} there falls from ${params.from} to ${params.to} of what's left after Codex's fee, on sales not covered by a revenue-share agreement`


/**
 * @param {{ to: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const fee_note_clause_transfer_on = (params) => `an amount under ${params.to} waits until you're owed at least ${params.to} before it's sent`


/**
 * @param {{ from: NonNullable<unknown>, to: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const fee_note_clause_transfer_rises = (params) => `the minimum transfer rises from ${params.from} to ${params.to}: an amount under ${params.to} waits until you're owed at least ${params.to}`


/**
 * @param {{ from: NonNullable<unknown>, to: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const fee_note_clause_transfer_falls = (params) => `the minimum transfer falls from ${params.from} to ${params.to}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const fee_note_and = () => `and`


/**
 * @param {{ date: NonNullable<unknown>, change: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const fee_note_lead_dated = (params) => `From ${params.date}, ${params.change}.`


/**
 * @param {{ change: NonNullable<unknown>, date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const fee_note_lead_earliest = (params) => `${params.change}, from ${params.date} at the earliest.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const fee_note_meta_dated = () => `Sales before then keep today's fee, and a subscription payment follows the date its invoice was raised.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const fee_note_meta_earliest = () => `The date is set once everyone the rise affects has been told, so it can move later but never earlier. Sales before it keep today's fee.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const fee_note_meta_mixed = () => `Both parts start on the same day. Sales before then keep today's fees.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const fee_note_meta_mixed_earliest = () => `Both parts start on the same day. The date is set once everyone the change affects has been told, so it can move later but never earlier. Sales before it keep today's fees.`


/**
 * @param {{ was: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const fee_note_meta_smaller = (params) => `That's less than the ${params.was} we first told you about, and the date hasn't changed.`


/**
 * @param {{ to: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const fee_note_meta_transfer = (params) => `Today every amount is sent, however small. Nothing is lost: it all goes once the total reaches ${params.to}.`


/**
 * @param {{ to: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const fee_note_meta_transfer_earliest = (params) => `Today every amount is sent, however small. Nothing is lost: it all goes once the total reaches ${params.to}. The date is set once everyone the change affects has been told, so it can move later but never earlier.`


/**
 * @param {{ date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const fee_note_meta_emailed = (params) => `We emailed you about this on ${params.date}.`


/**
 * @param {{ date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const fee_note_meta_emailed_it = (params) => `We emailed you about it on ${params.date}.`


/**
 * @param {{ figure: NonNullable<unknown>, date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const fee_note_meta_replaces = (params) => `This replaces the rise to ${params.figure} we told you about on ${params.date}, so it has its own 30 days' notice. Sales before it keep today's fee.`


/**
 * @param {{ date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const fee_note_list_dated = (params) => `From ${params.date},`


/**
 * @param {{ date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const fee_note_list_earliest = (params) => `From ${params.date} at the earliest,`


/**
 * @param {{ change: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const fee_note_list_change = (params) => `${params.change}.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const fee_note_meta_list = () => `Sales before each date keep today's fees. We emailed you about each change.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const fee_note_meta_list_unsent = () => `Sales before each date keep today's fees.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const fee_note_check_failed = () => `We couldn't check for upcoming fee changes.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const fee_note_check_none = () => `No upcoming fee changes.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const fee_note_try_again = () => `Try again`


/**
 * @param {{ count: NonNullable<unknown>, name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const price_note_edit_lead = (params) => `Your ${params.count} ${params.name} subscribers will be emailed about the new prices.`


/**
 * @param {{ name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const price_note_edit_lead_one = (params) => `Your 1 ${params.name} subscriber will be emailed about the new prices.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const price_note_edit_body = () => `Emails start at the next hourly run, and each person moves at their first renewal at least 30 days after their own email. New subscribers pay the new prices straight away.`


/**
 * @param {{ name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const price_note_edit_lead_monthly = (params) => `Your ${params.name} subscribers who pay monthly will be emailed about the new monthly price.`


/**
 * @param {{ name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const price_note_edit_lead_annual = (params) => `Your ${params.name} subscribers who pay annually will be emailed about the new annual price.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const price_note_edit_body_one = () => `Emails start at the next hourly run, and each person moves at their first renewal at least 30 days after their own email. New subscribers pay the new price straight away.`


/**
 * @param {{ to: NonNullable<unknown>, emailed: NonNullable<unknown>, total: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const price_note_going_out_lead = (params) => `Emails about ${params.to} are still going out: ${params.emailed} of ${params.total} sent.`


/**
 * @param {{ amount: NonNullable<unknown>, total: NonNullable<unknown>, emailed: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const price_note_going_out_body = (params) => `If you save a new price, it replaces ${params.amount}, and all ${params.total} are emailed about the new price instead, including the ${params.emailed} already told about ${params.amount}.`


/**
 * @param {{ to: NonNullable<unknown>, emailed: NonNullable<unknown>, total: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const price_note_going_out_lead_both = (params) => `Emails about ${params.to} are still going out: ${params.emailed} of ${params.total} sent.`


/**
 * @param {{ old: NonNullable<unknown>, total: NonNullable<unknown>, emailed: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const price_note_going_out_body_both = (params) => `If you save new prices, they replace ${params.old}, and all ${params.total} are emailed about the new prices instead, including the ${params.emailed} already told about ${params.old}.`


/**
 * @param {{ price: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const price_note_per_month = (params) => `${params.price}/mo`


/**
 * @param {{ price: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const price_note_per_year = (params) => `${params.price}/yr`


/**
 * @param {{ first: NonNullable<unknown>, second: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const price_note_or = (params) => `${params.first} or ${params.second}`


/**
 * @param {{ time: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const price_note_when_tomorrow = (params) => `${params.time} tomorrow`


/**
 * @param {{ time: NonNullable<unknown>, date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const price_note_when_on = (params) => `${params.time} on ${params.date}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const price_note_when_next_run = () => `the next hourly run`


/**
 * @param {{ time: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const price_note_run_today = (params) => `the ${params.time} run`


/**
 * @param {{ time: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const price_note_run_yesterday = (params) => `yesterday's ${params.time} run`


/**
 * @param {{ time: NonNullable<unknown>, date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const price_note_run_on = (params) => `the ${params.time} run on ${params.date}`


/**
 * @param {{ count: NonNullable<unknown>, name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const price_note_who_tier = (params) => `your ${params.count} ${params.name} subscribers`


/**
 * @param {{ name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const price_note_who_tier_one = (params) => `your 1 ${params.name} subscriber`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const price_note_who_course = (params) => `the ${params.count} people subscribed to this course`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const price_note_who_course_one = () => `the 1 person subscribed to this course`


/**
 * @param {{ count: NonNullable<unknown>, name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const price_note_who_all_tier = (params) => `all ${params.count} ${params.name} subscribers`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const price_note_who_all_course = (params) => `all ${params.count} people subscribed to this course`


/**
 * @param {{ count: NonNullable<unknown>, name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const price_note_count_tier = (params) => `${params.count} ${params.name} subscribers`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const price_note_count_course = (params) => `${params.count} people subscribed to this course`


/**
 * @param {{ name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const price_note_everyone_tier = (params) => `your ${params.name} subscribers`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const price_note_everyone_course = () => `the people subscribed to this course`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const price_note_saved_lead_tier = () => `New prices saved.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const price_note_saved_lead_tier_one_price = () => `New price saved.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const price_note_saved_lead_course = () => `New course prices saved.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const price_note_saved_lead_course_one_price = () => `New course price saved.`


/**
 * @param {{ who: NonNullable<unknown>, time: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const price_note_saved_start_tier = (params) => `We'll start emailing ${params.who} about them at ${params.time}.`


/**
 * @param {{ who: NonNullable<unknown>, time: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const price_note_saved_start_tier_one_price = (params) => `We'll start emailing ${params.who} about it at ${params.time}.`


/**
 * @param {{ who: NonNullable<unknown>, time: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const price_note_saved_start_course = (params) => `We'll start emailing ${params.who} at ${params.time}.`


/**
 * @param {{ to: NonNullable<unknown>, from: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const price_note_saved_moves_to = (params) => `Each moves to ${params.to} at their first renewal at least 30 days after their own email, and keeps paying ${params.from} until then.`


/**
 * @param {{ to: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const price_note_saved_moves_to_course = (params) => `Each moves to ${params.to} at their first renewal at least 30 days after their own email.`


/**
 * @param {{ to: NonNullable<unknown>, old: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const price_note_replaces_lead = (params) => `New price saved: ${params.to}. It replaces ${params.old}.`


/**
 * @param {{ to: NonNullable<unknown>, old: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const price_note_replaces_lead_both = (params) => `New prices saved: ${params.to}. They replace ${params.old}.`


/**
 * @param {{ who: NonNullable<unknown>, to: NonNullable<unknown>, time: NonNullable<unknown>, told: NonNullable<unknown>, old: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const price_note_replaces_start = (params) => `We'll start emailing ${params.who} about ${params.to} at ${params.time}, including the ${params.told} already told about ${params.old}.`


/**
 * @param {{ who: NonNullable<unknown>, to: NonNullable<unknown>, time: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const price_note_replaces_start_none_told = (params) => `We'll start emailing ${params.who} about ${params.to} at ${params.time}.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const price_note_moves = () => `Each moves at their first renewal at least 30 days after their own email.`


/**
 * @param {{ from: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const price_note_moves_keeps = (params) => `Each moves at their first renewal at least 30 days after their own email, and keeps paying ${params.from} until then.`


/**
 * @param {{ who: NonNullable<unknown>, to: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const price_note_running_lead = (params) => `Emailing ${params.who} about ${params.to}.`


/**
 * @param {{ perRun: NonNullable<unknown>, time: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const price_note_running_rate = (params) => `We email about ${params.perRun} an hour, so the rest by about ${params.time}.`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const price_note_running_held = (params) => `Our support team is handling the ${params.count}.`


/**
 * @param {{ run: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const price_note_running_as_of = (params) => `As of ${params.run}.`


/**
 * @param {{ time: NonNullable<unknown>, run: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const price_note_checked = (params) => `Checked at ${params.time}: nothing has changed since ${params.run}.`


/**
 * @param {{ perRun: NonNullable<unknown>, time: NonNullable<unknown>, done: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const price_note_checked_next = (params) => `The next ${params.perRun} go at ${params.time}, and the rest by about ${params.done}.`


/**
 * @param {{ time: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const price_note_checked_rest = (params) => `The rest go at ${params.time}.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const price_note_count_emailed = () => `emailed`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const price_note_count_scheduled = () => `moves scheduled`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const price_note_count_to_email = () => `still to email`


/**
 * @param {{ time: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const price_note_count_retrying = (params) => `to try again at ${params.time}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const price_note_count_held = () => `couldn't be moved yet`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const price_note_count_not_emailed = () => `couldn't be emailed`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const price_note_count_waiting = () => `waiting`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const price_note_what_prices = () => `the new prices`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const price_note_what_price = () => `the new price`


/**
 * @param {{ who: NonNullable<unknown>, what: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const price_note_done_all = (params) => `All ${params.who} have been emailed about ${params.what}.`


/**
 * @param {{ name: NonNullable<unknown>, what: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const price_note_done_one_tier = (params) => `Your 1 ${params.name} subscriber has been emailed about ${params.what}.`


/**
 * @param {{ what: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const price_note_done_one_course = (params) => `The 1 person subscribed to this course has been emailed about ${params.what}.`


/**
 * @param {{ emailed: NonNullable<unknown>, who: NonNullable<unknown>, what: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const price_note_done_some = (params) => `${params.emailed} of ${params.who} have been emailed about ${params.what}.`


/**
 * @param {{ count: NonNullable<unknown>, from: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const price_note_done_held_not_emailed = (params) => `Our support team is handling the ${params.count} we couldn't email; they keep paying ${params.from} until then.`


/**
 * @param {{ count: NonNullable<unknown>, from: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const price_note_done_held_not_moved = (params) => `Our support team is handling the ${params.count} we couldn't move yet; they keep paying ${params.from} until then.`


/**
 * @param {{ count: NonNullable<unknown>, from: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const price_note_done_held_both = (params) => `Our support team is handling the ${params.count} we couldn't email or move; they keep paying ${params.from} until then.`


/**
 * @param {{ time: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const price_note_finished_today = (params) => `Finished at ${params.time}.`


/**
 * @param {{ date: NonNullable<unknown>, time: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const price_note_finished_on = (params) => `Finished on ${params.date} at ${params.time}.`


/**
 * @param {{ who: NonNullable<unknown>, to: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const price_note_paused_lead = (params) => `We've paused emailing ${params.who} about ${params.to}.`


/**
 * @param {{ from: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const price_note_paused_body = (params) => `Our first emails couldn't be sent, so nobody has been moved and everyone keeps paying ${params.from} for now. Our support team has been told and will restart it; you don't need to do anything.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const price_note_load_failed = () => `We couldn't load how your price change is going.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const price_note_try_again = () => `Try again`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const price_note_check_again = () => `Check again`


/**
 * @param {{ name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const price_note_check_again_aria = (params) => `Check again how the ${params.name} price change is going`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const price_note_dismiss = () => `Dismiss`


/**
 * @param {{ name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const price_note_dismiss_aria = (params) => `Dismiss the ${params.name} price note`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const price_note_bar_label = () => `Emails sent`


/**
 * @param {{ date: NonNullable<unknown>, price: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_change_wait_billing_month = (params) => `You keep yearly billing until ${params.date}, then pay ${params.price} a month. Nothing is charged today.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_change_wait_aside_billing = () => `Changed your mind before then? Keep yearly billing from this page or from your account.`


/**
 * @param {{ currentPlan: NonNullable<unknown>, date: NonNullable<unknown>, plan: NonNullable<unknown>, price: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_change_wait_plan_and_billing_month = (params) => `You keep ${params.currentPlan}, billed yearly, until ${params.date}, then move to ${params.plan} at ${params.price} a month. Nothing is charged today.`


/**
 * @param {{ currentPlan: NonNullable<unknown>, date: NonNullable<unknown>, plan: NonNullable<unknown>, price: NonNullable<unknown>, movingPrice: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_change_wait_billing_instead = (params) => `You keep ${params.currentPlan}, billed yearly, until ${params.date}, then move to ${params.plan} at ${params.price} a month instead of ${params.movingPrice} a year. Nothing is charged today.`


/**
 * @param {{ plan: NonNullable<unknown>, date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_change_upgrade_then_billing_month = (params) => `${params.plan} starts now. Today you pay the difference for the rest of your year; monthly billing starts on ${params.date}.`


/**
 * @param {{ plan: NonNullable<unknown>, date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_change_same_price_then_billing_month = (params) => `${params.plan} starts now, and nothing is charged today; monthly billing starts on ${params.date}.`


/**
 * @param {{ date: NonNullable<unknown>, plan: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_change_keep_first_billing = (params) => `Upgrading cancels your switch to monthly billing on ${params.date}. ${params.plan} starts straight away, and we'll show you the charge before you confirm.`


/**
 * @param {{ currentPlan: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_change_billing_cancelled = (params) => `Your switch to monthly billing is cancelled. You're on ${params.currentPlan}, billed yearly, until you confirm.`


/**
 * @param {{ currentPlan: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_change_declined_after_keep_billing = (params) => `You're still on ${params.currentPlan}, billed yearly. Your switch to monthly billing was cancelled in the first step, so switch again if you'd still like it.`


/**
 * @param {{ date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_billing_notice_title_month = (params) => `Switching to monthly billing on ${params.date}`


/**
 * @param {{ plan: NonNullable<unknown>, price: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_billing_notice_body_month = (params) => `You keep yearly billing until then. ${params.plan} is ${params.price} a month after that.`


/**
 * @param {{ plan: NonNullable<unknown>, price: NonNullable<unknown>, laterPrice: NonNullable<unknown>, laterDate: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_billing_notice_body_later_month = (params) => `You keep yearly billing until then. ${params.plan} is ${params.price} a month after that, then ${params.laterPrice} a month from ${params.laterDate}.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_billing_keep = () => `Keep yearly billing`


/**
 * @param {{ date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_billing_from_month = (params) => `Monthly from ${params.date}`


/**
 * @param {{ plan: NonNullable<unknown>, date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_move_notice_title_billing_month = (params) => `Moving to ${params.plan}, billed monthly, on ${params.date}`


/**
 * @param {{ currentPlan: NonNullable<unknown>, plan: NonNullable<unknown>, price: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_move_notice_body_billing_month = (params) => `You keep ${params.currentPlan}, billed yearly, until then. ${params.plan} is ${params.price} a month after that.`


/**
 * @param {{ currentPlan: NonNullable<unknown>, plan: NonNullable<unknown>, price: NonNullable<unknown>, laterPrice: NonNullable<unknown>, laterDate: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_move_notice_body_billing_later_month = (params) => `You keep ${params.currentPlan}, billed yearly, until then. ${params.plan} is ${params.price} a month after that, then ${params.laterPrice} a month from ${params.laterDate}.`


/**
 * @param {{ date: NonNullable<unknown>, price: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_move_kept_billing = (params) => `You're staying on yearly billing. Your next payment on ${params.date} is ${params.price}.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_move_kept_billing_undated = () => `You're staying on yearly billing.`


/**
 * @param {{ date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_move_keep_failed_billing = (params) => `We couldn't keep yearly billing just now, so your switch to monthly billing is still set for ${params.date}. Please try again.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pricing_move_landed_billing = () => `Your switch to monthly billing has already happened at your renewal, so you're billed monthly now.`


/**
 * @param {{ date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const account_billing_change_survives_cancel = (params) => `If you reactivate, you'll still switch to monthly billing on ${params.date}, as you chose.`


/**
 * @param {{ errorId: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const subscription_refusal_scheduled_elsewhere = (params) => `This subscription can't be changed here just now. Please contact support and quote this reference: ${params.errorId}.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const subscription_refusal_scheduled_elsewhere_no_ref = () => `This subscription can't be changed here just now. Please contact support.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const player_preview_watch_again = () => `Watch preview again`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const player_preview_listen_again = () => `Listen to preview again`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const price_refusal_yearly_below_monthly = () => `The yearly price can't be less than the monthly price.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_bulk_label = () => `Selected content`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_bulk_selected = (params) => `${params.count} selected`


/**
 * @param {{ max: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_bulk_cap = (params) => `${params.max} at a time`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_bulk_clear = () => `Clear selection`


/**
 * @param {{ title: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_bulk_select_row = (params) => `Select “${params.title}”`


/**
 * @param {{ max: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_bulk_select_page = (params) => `Select every piece on this page, up to ${params.max}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_bulk_publish = () => `Publish`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_bulk_unpublish = () => `Unpublish`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_bulk_add_category = () => `Add to category`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_bulk_change_access = () => `Change access…`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_bulk_delete = () => `Delete…`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_bulk_busy_publish = (params) => `Publishing ${params.count}…`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_bulk_busy_unpublish = (params) => `Unpublishing ${params.count}…`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_bulk_busy_delete = (params) => `Deleting ${params.count}…`


/**
 * @param {{ count: NonNullable<unknown>, category: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_bulk_busy_categories = (params) => `Adding ${params.count} to “${params.category}”…`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_bulk_busy_access = (params) => `Changing access for ${params.count}…`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_bulk_show = () => `Show`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_bulk_hide = () => `Hide`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_bulk_fix = () => `Fix it`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_bulk_problems_label = () => `What didn’t go through`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_bulk_request_failed = () => `That didn’t go through, so some pieces may not have changed. The list now shows where each one is.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_bulk_rate_limited = () => `Too many changes at once. Wait a minute, then try again.`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_bulk_published_all = (params) => `Published ${params.count}.`


/**
 * @param {{ done: NonNullable<unknown>, total: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_bulk_published_some = (params) => `Published ${params.done} of ${params.total}.`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_bulk_unpublished_all = (params) => `Unpublished ${params.count}.`


/**
 * @param {{ done: NonNullable<unknown>, total: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_bulk_unpublished_some = (params) => `Unpublished ${params.done} of ${params.total}.`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_bulk_deleted_all = (params) => `Deleted ${params.count}.`


/**
 * @param {{ done: NonNullable<unknown>, total: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_bulk_deleted_some = (params) => `Deleted ${params.done} of ${params.total}.`


/**
 * @param {{ count: NonNullable<unknown>, category: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_bulk_filed_all = (params) => `Added ${params.count} to “${params.category}”.`


/**
 * @param {{ done: NonNullable<unknown>, total: NonNullable<unknown>, category: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_bulk_filed_some = (params) => `Added ${params.done} of ${params.total} to “${params.category}”.`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_bulk_access_all = (params) => `Changed access for ${params.count}.`


/**
 * @param {{ done: NonNullable<unknown>, total: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_bulk_access_some = (params) => `Changed access for ${params.done} of ${params.total}.`


/**
 * @param {{ title: NonNullable<unknown>, type: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_bulk_scheduled_one = (params) => `“${params.title}” goes live when its ${params.type} is ready.`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_bulk_scheduled_many = (params) => `${params.count} go live when their media is ready.`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_bulk_unchanged = (params) => `${params.count} needed no change.`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_bulk_problems_publish = (params) => `${params.count} couldn’t go live.`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_bulk_problems_unpublish = (params) => `${params.count} couldn’t be unpublished.`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_bulk_problems_delete = (params) => `${params.count} left alone.`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_bulk_problems_categories = (params) => `${params.count} couldn’t be added.`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_bulk_problems_access = (params) => `${params.count} couldn’t be changed.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_bulk_unnamed = () => `A piece`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_bulk_not_done = (params) => `${params.count} not done: try again.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_bulk_failed_piece = () => `Something went wrong with this one. Try again.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_bulk_gone = () => `It was deleted elsewhere.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_refresh_failed = () => `Couldn’t refresh your content.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_refresh_failed_again = () => `Still couldn’t refresh your content.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_access_title_one = () => `Change access · 1 piece`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_access_title = (params) => `Change access · ${params.count} pieces`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_access_submit = (params) => `Change access for ${params.count}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_access_live_note = () => `A live piece changes at once.`


/**
 * @param {{ title: NonNullable<unknown>, from: NonNullable<unknown>, to: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_access_reprice_one = (params) => `Changes the price of 1 piece: “${params.title}”, ${params.from} → ${params.to}.`


/**
 * @param {{ count: NonNullable<unknown>, to: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_access_reprice_many = (params) => `Changes the price of ${params.count} pieces to ${params.to}.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_access_buyers_keep_one = () => `The 1 person who has it keeps watching.`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_access_buyers_keep = (params) => `The ${params.count} people who have it keep watching.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_access_buyers_keep_all = () => `Everyone who has them keeps watching.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_access_keeps_tiers = () => `Each piece keeps its tiers.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_access_stops_sold_one = () => `1 piece stops being sold.`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_access_stops_sold = (params) => `${params.count} pieces stop being sold.`


/**
 * @param {{ title: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_access_left_alone_one = (params) => `“${params.title}” will be left alone: people have it, bought or given, and this would end their playback.`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_access_left_alone = (params) => `${params.count} pieces people have, bought or given, will be left alone: this would end their playback.`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_delete_many_title = (params) => `Delete ${params.count} pieces?`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_delete_many_body = (params) => `${params.count} will be deleted. Nobody can watch a deleted piece, and this can’t be undone.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_delete_many_body_one = () => `1 will be deleted. Nobody can watch a deleted piece, and this can’t be undone.`


/**
 * @param {{ name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_delete_kept_one_title = (params) => `${params.name} will be left alone.`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_delete_kept_one_body = (params) => `${params.count} people have it, bought or given, and deleting it would end their playback.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_delete_kept_one_body_single = () => `1 person has it, bought or given, and deleting it would end their playback.`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_delete_kept_title = (params) => `${params.count} pieces will be left alone.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_delete_kept_body = () => `People have them, bought or given, and deleting them would end their playback.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_delete_unpublish_keeps_it = () => `Unpublishing it takes it off sale, and they keep watching.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_delete_unpublish_keeps_them = () => `Unpublishing them takes them off sale, and they keep watching.`


/**
 * @param {{ name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_delete_unpublish_keeps_named = (params) => `Unpublishing ${params.name} takes it off sale, and they keep watching.`


/**
 * @param {{ titles: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_delete_unpublish_keeps_named_many = (params) => `Unpublishing ${params.titles} takes them off sale, and they keep watching.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_delete_unpublish_ends_it = () => `Unpublishing it would end their playback too.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_delete_unpublish_ends_them = () => `Unpublishing them would end their playback too.`


/**
 * @param {{ name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_delete_unpublish_ends_named = (params) => `Unpublishing ${params.name} would end their playback too.`


/**
 * @param {{ titles: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_delete_unpublish_ends_named_many = (params) => `Unpublishing ${params.titles} would end their playback too.`


/**
 * @param {{ name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_delete_unpublish_ends_named_stays = (params) => `Unpublishing ${params.name} would end their playback too, so it stays up.`


/**
 * @param {{ titles: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_delete_unpublish_ends_named_many_stays = (params) => `Unpublishing ${params.titles} would end their playback too, so they stay up.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_delete_unpublish_it = () => `Unpublish it instead`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_delete_unpublish_them = () => `Unpublish them instead`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_delete_count = (params) => `Delete ${params.count}`


/**
 * @param {{ title: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_delete_one_title = (params) => `Delete “${params.title}”?`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_delete_one_body = () => `Nobody can watch a deleted piece, and this can’t be undone.`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_delete_bought_title = (params) => `${params.count} people have it.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_delete_bought_title_one = () => `1 person has it.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_delete_bought_body = () => `Deleting ends their playback, and it can’t be undone.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_delete_unpublish_instead = () => `Unpublish instead`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_delete_confirm = () => `Delete`


/**
 * @param {{ title: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_delete_failed = (params) => `Couldn’t delete “${params.title}”. Try again.`


/**
 * @param {{ title: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_deleted_one = (params) => `Deleted “${params.title}”.`


/**
 * @param {{ title: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_row_actions = (params) => `Actions for “${params.title}”`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_row_edit = () => `Edit`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_row_preview = () => `Preview`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_row_copy_link = () => `Copy link`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_row_link_copied = () => `Link copied.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_row_link_failed = () => `Couldn’t copy the link.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_row_publish = () => `Publish`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_row_unpublish = () => `Unpublish`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const studio_content_row_delete = () => `Delete…`


/**
 * @param {{ org: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const for_you_page_title = (params) => `For you · ${params.org}`


/**
 * @param {{ name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const for_you_welcome_back = (params) => `Welcome back, ${params.name}.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const for_you_welcome = () => `Welcome back.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const for_you_half_yours = () => `For me`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const for_you_jumps_label = () => `On this page`


/**
 * @param {{ org: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const for_you_half_org = (params) => `From ${params.org}`


/**
 * @param {{ org: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const for_you_half_org_line = (params) => `What ${params.org} picked, and the rest of the library.`


/**
 * @param {{ percent: NonNullable<unknown>, year: NonNullable<unknown>, months: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const for_you_saving_line = (params) => `Save ${params.percent}% with a year: ${params.year} instead of ${params.months}.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const for_you_switch_yearly = () => `Switch to yearly`


/**
 * @param {{ tier: NonNullable<unknown>, date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const for_you_member_kicker = (params) => `${params.tier} member · renews on ${params.date}`


/**
 * @param {{ tier: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const for_you_member_kicker_plain = (params) => `${params.tier} member`


/**
 * @param {{ tier: NonNullable<unknown>, date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const for_you_member_ending_kicker = (params) => `Your ${params.tier} membership ends on ${params.date}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const for_you_member_line = () => `Your membership opens everything here.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const for_you_member_ending_line = () => `Keep it, and everything here stays open to you.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const for_you_keep_membership = () => `Keep my membership`


/**
 * @param {{ org: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const for_you_team_kicker = (params) => `On the ${params.org} team`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const for_you_team_line = () => `Everything here is open to you.`


/**
 * @param {{ org: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const for_you_follows_kicker = (params) => `You follow ${params.org}`


/**
 * @param {{ org: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const for_you_bought_kicker = (params) => `Yours to keep at ${params.org}`


/**
 * @param {{ org: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const for_you_offer_line = (params) => `Everything at ${params.org}, with one membership.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const for_you_become_member = () => `Become a member`


/**
 * @param {{ month: NonNullable<unknown>, year: NonNullable<unknown>, percent: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const for_you_offer_fine = (params) => `${params.month} a month, or ${params.year} a year (save ${params.percent}%). Cancel any time.`


/**
 * @param {{ month: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const for_you_offer_fine_monthly = (params) => `${params.month} a month. Cancel any time.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const for_you_continue_title = () => `Continue`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const for_you_continue_count = (params) => `${params.count} in progress`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const for_you_your_library = () => `Your library`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const for_you_continue_failed = () => `Continue couldn’t load just now.`


/**
 * @param {{ title: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const for_you_card_more = (params) => `More for ${params.title}`


/**
 * @param {{ title: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const for_you_card_close = (params) => `Close the menu for ${params.title}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const for_you_card_details = () => `Details`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const for_you_card_remove = () => `Remove from Continue`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const for_you_card_finished = () => `Mark as finished`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const for_you_remove_failed = () => `Couldn’t remove it from Continue. Try again.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const for_you_finish_failed = () => `Couldn’t mark it as finished. Try again.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const for_you_undo = () => `Undo`


/**
 * @param {{ title: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const for_you_removed_undo = (params) => `Removed ${params.title} from Continue. It is still in Your library.`


/**
 * @param {{ title: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const for_you_finished_undo = (params) => `Marked ${params.title} as finished.`


/**
 * @param {{ title: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const for_you_undo_remove_failed = (params) => `Couldn’t undo. ${params.title} is still out of Continue.`


/**
 * @param {{ title: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const for_you_undo_finish_failed = (params) => `Couldn’t undo. ${params.title} is still marked as finished.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const for_you_start_title = () => `Start here`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const for_you_start_line = () => `Nothing in progress yet. Start with this one; when you stop, it waits here.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const for_you_portal_title = () => `Your portal`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const for_you_portals_title = () => `Your portals`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const for_you_portals_in_progress = (params) => `${params.count} in progress`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const for_you_portals_not_started = (params) => `${params.count} not started`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const for_you_portals_finished = (params) => `${params.count} finished`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const for_you_portals_all = () => `Portals`


/**
 * @param {{ done: NonNullable<unknown>, total: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const for_you_portal_practices = (params) => `${params.done} of ${params.total} practices`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const for_you_portal_not_started = () => `Not started`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const for_you_portal_finished = () => `Finished`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const for_you_portals_failed = () => `Your portals couldn’t load just now.`


/**
 * @param {{ done: NonNullable<unknown>, total: NonNullable<unknown>, time: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const for_you_path_left = (params) => `${params.done} of ${params.total} practices · about ${params.time} to go`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const for_you_path_walked = () => `You have walked the whole path.`


/**
 * @param {{ done: NonNullable<unknown>, total: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const for_you_path_stage_count = (params) => `${params.done} of ${params.total}`


/**
 * @param {{ numeral: NonNullable<unknown>, name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const for_you_path_next = (params) => `Next · Stage ${params.numeral}, ${params.name}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const for_you_path_start = () => `Start practice`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const for_you_path_start_reading = () => `Start reading`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const for_you_path_done_over = () => `The whole path, walked`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const for_you_path_done_line = () => `You can walk any practice again.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const for_you_path_stages = () => `Its stages`


/**
 * @param {{ numeral: NonNullable<unknown>, name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const for_you_path_stage_open = (params) => `Stage ${params.numeral}, ${params.name}`


/**
 * @param {{ total: NonNullable<unknown>, done: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const for_you_path_stage_many = (params) => `${params.total} practices, ${params.done} done`


/**
 * @param {{ total: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const for_you_path_stage_list = (params) => `${params.total} practices`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const for_you_path_row_again = () => `Again`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const for_you_path_row_start = () => `Start`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const for_you_path_row_read = () => `Read`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const for_you_path_row_open = () => `Open`


/**
 * @param {{ when: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const for_you_new_since = (params) => `New since ${params.when}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const for_you_new_this_week = () => `New this week`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const for_you_new_count = (params) => `${params.count} new`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const for_you_since_today = () => `earlier today`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const for_you_since_yesterday = () => `yesterday`


/**
 * @param {{ day: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const for_you_since_last = (params) => `last ${params.day}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const new_since_page_title = () => `New since you were last here`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const new_since_back = () => `For you`


/**
 * @param {{ mix: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const new_since_line = (params) => `${params.mix}. Newest first.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const new_since_line_none = () => `Nothing new.`


/**
 * @param {{ when: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const new_since_empty = (params) => `Nothing new since ${params.when}. You have seen it all.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const new_since_this_week = () => `this week`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const new_since_failed = () => `What is new did not load. Refresh the page to try again.`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const new_since_capped = (params) => `The newest ${params.count} are here.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const you_page_title = () => `You`


/**
 * @param {{ account: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const you_signed_in = (params) => `Signed in with your ${params.account}.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const you_account_link = () => `Revelations account`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const you_numbers = () => `no|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve`


/**
 * @param {{ org: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const you_place = (params) => `Your place at ${params.org}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const you_place_failed = () => `Your place here did not load. Refresh the page to try again.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const you_follow = () => `You follow`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const you_follow_line = (params) => `${params.count} free pieces are open to you.`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const you_follow_line_one = (params) => `${params.count} free piece is open to you.`


/**
 * @param {{ org: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const you_follow_off = (params) => `Follow ${params.org}`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const you_follow_off_line = (params) => `${params.count} free pieces open once you follow.`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const you_follow_off_line_one = (params) => `${params.count} free piece opens once you follow.`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const you_own = (params) => `You own ${params.count} things`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const you_own_one = (params) => `You own ${params.count} thing`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const you_own_line = () => `Yours to keep, whatever else changes.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const you_buy = () => `Buy one thing`


/**
 * @param {{ price: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const you_buy_line = (params) => `Single pieces and portals, from ${params.price}.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const you_member = () => `You are a member`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const you_team = () => `You are on the team`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const you_member_line = () => `Everything in the library is open to you.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const you_become_member = () => `Become a member`


/**
 * @param {{ price: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const you_become_member_line = (params) => `Everything in the library, from ${params.price} a month.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const you_see_membership = () => `See membership`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const you_settings = () => `Settings`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const you_theme_dark = () => `Dark theme`


/**
 * @param {{ org: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const you_install = (params) => `Add ${params.org} to your home screen`


/**
 * @param {{ org: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const you_install_line = (params) => `Opens like an app, with ${params.org}’s own icon and name.`


/**
 * @param {{ org: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const you_install_line_name = (params) => `Opens like an app, with ${params.org}’s own name.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const you_install_how = () => `How`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const you_install_toast = () => `Share, then “Add to Home Screen”.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const you_studio_open = () => `Open`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const you_sign_out = () => `Sign out`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const frame_badge_payment = () => `a payment needs you`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const frame_badge_payments = (params) => `${params.count} payments need you`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const frame_you_payment = () => `You, a payment needs you`


/**
 * @param {{ tier: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const for_you_member_due_kicker = (params) => `${params.tier} member · a payment is due`


/**
 * @param {{ date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const you_member_until = (params) => `You are a member, until ${params.date}`


/**
 * @param {{ date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const you_member_ends_line = (params) => `Everything is open to you until ${params.date}.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const you_member_due_line = () => `A payment did not go through. Everything stays open while we try again.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const you_your_membership = () => `Your membership`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const you_edit_profile = () => `Edit your profile`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const you_profile = () => `Your profile`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const you_pic_change = () => `Change picture`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const you_pic_remove = () => `Remove`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const you_pic_add = () => `Add a picture`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const you_pic_hint = () => `A square picture works best, up to 5 MB.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const you_pic_added = () => `Picture added. Save to keep it.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const you_pic_changed = () => `Picture changed. Save to keep it.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const you_pic_removed = () => `Picture removed. Your initial shows instead.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const you_name = () => `Your name`


/**
 * @param {{ org: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const you_name_line = (params) => `The name ${params.org} and its makers see. It is the same on every Revelations page you belong to.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const you_name_needed = () => `Your name cannot be empty.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const you_save = () => `Save`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const you_saving = () => `Saving`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const you_cancel = () => `Cancel`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const you_undo = () => `Undo`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const you_save_failed = () => `We could not save that. Your changes are still here: try again.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const you_saved = () => `Saved. Your name is changed everywhere you are signed in.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const you_account = () => `Your account`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const you_email = () => `Email`


/**
 * @param {{ email: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const you_email_line = (params) => `${params.email}. You sign in with it.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const you_password = () => `Password`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const you_password_line = () => `You sign in with your email and a password.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const you_change = () => `Change`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const you_close = () => `Close`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const you_pw_form = () => `Change your password`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const you_pw_now = () => `Your password now`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const you_pw_new = () => `A new password`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const you_pw_rule = () => `At least 8 characters.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const you_pw_others = () => `Sign me out on my other devices`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const you_pw_save = () => `Change password`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const you_pw_show = () => `Show the passwords`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const you_pw_hide = () => `Hide the passwords`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const you_pw_forgot = () => `Forgotten it?`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const you_pw_forgot_link = () => `Email me a link to set a new one`


/**
 * @param {{ email: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const you_pw_sent = (params) => `We have sent a link to ${params.email}. It works for an hour.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const you_pw_wrong = () => `That is not your password now.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const you_pw_short = () => `A new password needs at least 8 characters.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const you_pw_busy = () => `Too many tries. Wait a few minutes, then try again.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const you_pw_failed = () => `We could not change your password. Try again.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const you_pw_changed = () => `Password changed. You are still signed in here.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const you_revelations = () => `Your Revelations account`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const you_revelations_line = () => `Your public page, the emails you get, and closing your account.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const you_open = () => `Open`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_page_title = () => `Your membership`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_title_none = () => `Membership`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_back = () => `You`


/**
 * @param {{ tier: NonNullable<unknown>, price: NonNullable<unknown>, date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_line_renews = (params) => `${params.tier}, ${params.price}. Renews on ${params.date}.`


/**
 * @param {{ tier: NonNullable<unknown>, date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_line_ends = (params) => `${params.tier}, until ${params.date}.`


/**
 * @param {{ tier: NonNullable<unknown>, price: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_line_due = (params) => `${params.tier}, ${params.price}. A payment is due.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_line_pieces = () => `You are not a member. What you bought is listed below.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_line_none = () => `You are not a member yet.`


/**
 * @param {{ price: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_price_month = (params) => `${params.price} a month`


/**
 * @param {{ price: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_price_year = (params) => `${params.price} a year`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_your_plan = () => `Your plan`


/**
 * @param {{ date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_status_renews = (params) => `Renews on ${params.date}.`


/**
 * @param {{ date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_status_ends = (params) => `You cancelled. It ends on ${params.date}, and everything stays open until then.`


/**
 * @param {{ date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_status_due = (params) => `A payment is due. We try your card again on ${params.date}.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_status_due_soon = () => `A payment is due. We try your card again soon.`


/**
 * @param {{ date: NonNullable<unknown>, price: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_status_to_monthly = (params) => `Moves to monthly on ${params.date}: ${params.price} a month. Nothing is credited for the rest of the year.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_opens = () => `It opens everything in the library, the members’ portals, and whatever is made next.`


/**
 * @param {{ year: NonNullable<unknown>, percent: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_foot_saving = (params) => `${params.year} a year saves ${params.percent}%.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_switch_yearly = () => `Switch to yearly`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_foot_waits = () => `Nothing changes until then.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_stay_yearly = () => `Stay yearly`


/**
 * @param {{ price: NonNullable<unknown>, date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_foot_keep = (params) => `Keep it, and nothing changes: ${params.price} from ${params.date}. You are not charged until then.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_keep = () => `Keep my membership`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_manage = () => `Change or cancel`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_change_plan = () => `Change plan`


/**
 * @param {{ percent: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_change_month = (params) => `Monthly now. Yearly saves ${params.percent}%.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_change_month_plain = () => `Monthly now. Yearly is there too.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_change_year = () => `Yearly now. Monthly is there too.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_see_plans = () => `See the plans`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_close = () => `Close`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_cancel_row = () => `Cancel your membership`


/**
 * @param {{ date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_cancel_row_line = (params) => `You keep everything until ${params.date}.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_cancel = () => `Cancel`


/**
 * @param {{ tier: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_opt_month = (params) => `${params.tier}, monthly`


/**
 * @param {{ tier: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_opt_year = (params) => `${params.tier}, yearly`


/**
 * @param {{ price: NonNullable<unknown>, percent: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_opt_year_saving = (params) => `${params.price} a year, saving ${params.percent}%`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_your_tag = () => `Your plan`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_keep_first = () => `Keep your membership first`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_choose = () => `Choose`


/**
 * @param {{ org: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_one_plan = (params) => `${params.org} has one plan. With more, each shows here with its own two prices.`


/**
 * @param {{ plan: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_move_label = (params) => `Move to ${params.plan}`


/**
 * @param {{ due: NonNullable<unknown>, year: NonNullable<unknown>, date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_confirm_year = (params) => `Yearly starts today. You pay ${params.due} now: ${params.year}, less what is left of this month. It then renews each year on ${params.date}.`


/**
 * @param {{ plan: NonNullable<unknown>, due: NonNullable<unknown>, price: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_confirm_now = (params) => `${params.plan} starts today. You pay ${params.due} now, then ${params.price}.`


/**
 * @param {{ date: NonNullable<unknown>, price: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_confirm_wait_month = (params) => `Monthly starts when this year ends, on ${params.date}: then ${params.price} a month. Nothing is charged or credited today.`


/**
 * @param {{ plan: NonNullable<unknown>, date: NonNullable<unknown>, price: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_confirm_wait = (params) => `${params.plan} starts on ${params.date}: then ${params.price}. Nothing is charged today.`


/**
 * @param {{ due: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_pay_and_move = (params) => `Pay ${params.due} and move to yearly`


/**
 * @param {{ due: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_pay_and_change = (params) => `Pay ${params.due} and change`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_move_monthly = () => `Move to monthly`


/**
 * @param {{ plan: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_move_to = (params) => `Move to ${params.plan}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_not_now = () => `Not now`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_paying = () => `Paying`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_moving = () => `Moving`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_working = () => `One moment`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_preview_failed = () => `We could not work out the price. Try again.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_price_moved = () => `The price moved since you looked. This is it now.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_declined = () => `Your bank turned that down. Nothing has changed: change your card, then try again.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_refused = () => `We could not do that. Nothing has changed.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_try_again = () => `Try again`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_cancel_lead = () => `If you cancel now:`


/**
 * @param {{ date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_cancel_tick_open = (params) => `Everything stays open until ${params.date}. You are not charged again.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_cancel_tick_close = () => `After that, the members’ pieces and portals close.`


/**
 * @param {{ titles: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_cancel_tick_bought = (params) => `What you bought stays yours: ${params.titles}.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_cancel_tick_place = () => `Your place in everything you started is kept, if you come back.`


/**
 * @param {{ date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_cancel_on = (params) => `Cancel on ${params.date}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_cancelling = () => `Cancelling`


/**
 * @param {{ due: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_done_yearly = (params) => `Done. You are yearly now: ${params.due} paid today. The receipt is below.`


/**
 * @param {{ plan: NonNullable<unknown>, due: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_done_now = (params) => `Done. You are on ${params.plan} now: ${params.due} paid today.`


/**
 * @param {{ date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_done_monthly = (params) => `Done. You move to monthly on ${params.date}. Nothing is charged today.`


/**
 * @param {{ plan: NonNullable<unknown>, date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_done_wait = (params) => `Done. You move to ${params.plan} on ${params.date}. Nothing is charged today.`


/**
 * @param {{ plan: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_kept_plan = (params) => `Kept. You stay on ${params.plan}.`


/**
 * @param {{ date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_cancelled = (params) => `Cancelled. Everything stays open until ${params.date}.`


/**
 * @param {{ date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_kept = (params) => `Kept. Your membership renews on ${params.date}.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_plan_failed = () => `We could not load your plan.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_payment = () => `Payment`


/**
 * @param {{ brand: NonNullable<unknown>, last4: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_card = (params) => `${params.brand} ending ${params.last4}`


/**
 * @param {{ month: NonNullable<unknown>, year: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_card_expires = (params) => `Expires ${params.month}/${params.year}.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_card_declined = () => `Your bank turned down the last payment.`


/**
 * @param {{ plans: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_card_pays = (params) => `Pays for ${params.plans}.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_card_change = () => `Change`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_card_opening = () => `Opening`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_card_note = () => `Changing your card opens Stripe’s own secure page, then brings you back here.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_card_failed = () => `We could not show your card.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_card_none = () => `No card is kept`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_card_none_line = () => `You pay each time you buy something.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_card_open_failed = () => `We could not open Stripe’s page. Try again.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_change_card = () => `Change card`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_receipts = () => `Receipts`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_receipt = () => `Receipt`


/**
 * @param {{ what: NonNullable<unknown>, date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_receipt_label = (params) => `Receipt for ${params.what}, ${params.date}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_receipt_failed = () => `We could not open that receipt. Try again.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_rc_paid = () => `Paid`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_rc_open = () => `Did not go through`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_rc_refunded = () => `Refunded`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_rc_membership = () => `Membership`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_rc_course_plan = () => `Portal plan`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_rc_portal = () => `Portal`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_rc_piece = () => `Piece`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_rc_more = () => `Show more`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_rc_all = () => `Show all`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_rc_fewer = () => `Show fewer`


/**
 * @param {{ org: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_rc_empty = (params) => `No receipts yet. Whatever you pay for at ${params.org} is listed here, with a receipt for each.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_rc_failed = () => `We could not load your receipts.`


/**
 * @param {{ price: NonNullable<unknown>, date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_banner_member = (params) => `Your payment of ${params.price} did not go through. Everything stays open while we try again on ${params.date}. If the card is not changed, the membership ends after the last try.`


/**
 * @param {{ price: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_banner_member_soon = (params) => `Your payment of ${params.price} did not go through. Everything stays open while we try again. If the card is not changed, the membership ends after the last try.`


/**
 * @param {{ price: NonNullable<unknown>, plan: NonNullable<unknown>, date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_banner_plan = (params) => `Your payment of ${params.price} for ${params.plan} did not go through. It stays open while we try again on ${params.date}. If the card is not changed, that plan ends after the last try.`


/**
 * @param {{ price: NonNullable<unknown>, plan: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_banner_plan_soon = (params) => `Your payment of ${params.price} for ${params.plan} did not go through. It stays open while we try again. If the card is not changed, that plan ends after the last try.`


/**
 * @param {{ count: NonNullable<unknown>, list: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_banner_many = (params) => `${params.count} payments did not go through: ${params.list}. Everything stays open while we try your card again. If it is not changed, each plan ends after its last try.`


/**
 * @param {{ plan: NonNullable<unknown>, price: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_banner_item = (params) => `${params.plan}, ${params.price}`


/**
 * @param {{ price: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_offer_from = (params) => `From ${params.price} a month`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_offer_title = () => `Everything here, with one membership`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_offer_all = () => `Everything in the library`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_offer_portals = () => `The members’ portals`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_offer_next = () => `Whatever is made next`


/**
 * @param {{ percent: NonNullable<unknown>, year: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_offer_save = (params) => `Save ${params.percent}% with a year: ${params.year}. Cancel any time.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_offer_kept = () => `What you bought stays yours.`


/**
 * @param {{ month: NonNullable<unknown>, year: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_offer_prices = (params) => `${params.month} a month, or ${params.year} a year`


/**
 * @param {{ month: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_offer_prices_month = (params) => `${params.month} a month`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_become = () => `Become a member`


/**
 * @param {{ org: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_offer_none = (params) => `${params.org} has no membership on offer just now.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_pp_title = () => `Your portal plans`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_pp_lede_one_member = () => `A portal’s own plan, apart from your membership. It opens its portal only.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_pp_lede_many_member = () => `Each portal’s own plan, apart from your membership. Each opens its portal only.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_pp_lede_one = () => `A portal’s own plan, apart from a membership. It opens its portal only.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_pp_lede_many = () => `Each portal’s own plan, apart from a membership. Each opens its portal only.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_pp_over = () => `Portal plan`


/**
 * @param {{ date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_pp_ends = (params) => `You cancelled. It stays open until ${params.date}.`


/**
 * @param {{ date: NonNullable<unknown>, price: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_pp_to_monthly = (params) => `Moves to monthly on ${params.date}: ${params.price} a month.`


/**
 * @param {{ stages: NonNullable<unknown>, practices: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_pp_opens = (params) => `Its ${params.stages} stages and ${params.practices} practices, and whatever is added to it.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_pp_opens_plain = () => `Its stages and practices, and whatever is added to it.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_pp_change = () => `Change`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_pp_cancel = () => `Cancel`


/**
 * @param {{ name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_pp_keep = (params) => `Keep ${params.name}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_pp_keep_it = () => `Keep it`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_pp_monthly = () => `Monthly`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_pp_yearly = () => `Yearly`


/**
 * @param {{ name: NonNullable<unknown>, interval: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_pp_move_label = (params) => `Move ${params.name} to ${params.interval}`


/**
 * @param {{ name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_pp_cancel_lead = (params) => `If you cancel ${params.name} now:`


/**
 * @param {{ date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_pp_tick_open = (params) => `It stays open until ${params.date}. You are not charged again.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_pp_tick_close = () => `After that its stages close. Where you got to is kept, if you come back.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_pp_tick_member = () => `Your membership is not changed.`


/**
 * @param {{ name: NonNullable<unknown>, due: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_pp_done_yearly = (params) => `Done. ${params.name} is yearly now: ${params.due} paid today. The receipt is listed.`


/**
 * @param {{ name: NonNullable<unknown>, date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_pp_done_monthly = (params) => `Done. ${params.name} moves to monthly on ${params.date}. Nothing is charged today.`


/**
 * @param {{ name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_pp_stayed = (params) => `Kept. ${params.name} stays yearly.`


/**
 * @param {{ name: NonNullable<unknown>, date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_pp_cancelled = (params) => `Cancelled. ${params.name} stays open until ${params.date}.`


/**
 * @param {{ name: NonNullable<unknown>, date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_pp_kept = (params) => `Kept. ${params.name} renews on ${params.date}.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_pp_not_sold = () => `This portal is not offered monthly and yearly just now.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_pp_due_first = () => `A payment is due. Change your card first, then change.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_pp_off_sale = () => `This portal is no longer offered, so it cannot be kept.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const membership_pp_failed = () => `We could not load your portal plans.`


/**
 * @param {{ plan: NonNullable<unknown>, date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pay_line_one = (params) => `Your last payment for ${params.plan} did not go through. Everything stays open while we try again on ${params.date}.`


/**
 * @param {{ plan: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pay_line_one_soon = (params) => `Your last payment for ${params.plan} did not go through. Everything stays open while we try again.`


/**
 * @param {{ count: NonNullable<unknown>, plans: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pay_line_many = (params) => `${params.count} payments did not go through, for ${params.plans}. Everything stays open while we try your card again.`


/**
 * @param {{ date: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pay_line_piece = (params) => `This is open with your membership. Its last payment did not go through, and we try again on ${params.date}.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pay_line_piece_soon = () => `This is open with your membership. Its last payment did not go through, and we try again soon.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pay_line_card = () => `Change your card`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const pay_line_see = () => `See them`


/**
 * @param {{ a: NonNullable<unknown>, b: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const list_and = (params) => `${params.a} and ${params.b}`


/**
 * @param {{ org: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const for_you_picked_title = (params) => `Picked by ${params.org}`


/**
 * @param {{ org: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const for_you_picked_newest = (params) => `The newest from ${params.org}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const for_you_pick_new = () => `New`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const for_you_pick_practices_one = () => `1 practice`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const for_you_pick_practices_other = (params) => `${params.count} practices`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const for_you_pick_single = () => `A single purchase`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const for_you_pick_watch = () => `Watch now`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const for_you_pick_listen = () => `Listen now`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const for_you_pick_read = () => `Read now`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const for_you_pick_guided = () => `A guided path`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const for_you_topics_title = () => `Explore by topic`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const for_you_topics_all = (params) => `All ${params.count} topics`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const for_you_topics_fewer = () => `Fewer topics`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const for_you_topics_failed = () => `Couldn’t load the topics. Reload the page to try again.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const for_you_topic_count_one = () => `1 piece`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const for_you_topic_count_other = (params) => `${params.count} pieces`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const for_you_library_title = () => `Also in the library`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const for_you_library_browse = () => `Browse`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const for_you_start_portals_title = () => `Portals`


/**
 * @param {{ org: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const for_you_start_portals_line = (params) => `Each one is a guided path through ${params.org}’s practices, one stage at a time.`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const for_you_see_all = (params) => `See all ${params.count}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const for_you_see_all_plain = () => `See all`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const kind_count_video_one = () => `1 video`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const kind_count_video_other = (params) => `${params.count} videos`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const kind_count_audio_one = () => `1 recording`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const kind_count_audio_other = (params) => `${params.count} recordings`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const kind_count_written_one = () => `1 article`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const kind_count_written_other = (params) => `${params.count} articles`


/**
 * @param {{ n: NonNullable<unknown>, all: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const kind_count_of = (params) => `${params.n} of ${params.all}`


/**
 * @param {{ all: NonNullable<unknown>, open: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const kind_sub_open = (params) => `${params.all}, ${params.open} open to you.`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const kind_capped = (params) => `The newest ${params.count} are here.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const kind_failed = () => `Couldn’t load these. Reload the page to try again.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const kind_failed_retry = () => `Try again`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const offline_could_not_reach = () => `Couldn't reach the server. Check your connection, then try again.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const kind_empty_video = () => `Nothing to watch here yet.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const kind_empty_audio = () => `Nothing to listen to here yet.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const kind_empty_written = () => `Nothing to read here yet.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const kind_more_video = () => `More videos`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const kind_more_audio = () => `More recordings`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const kind_more_written = () => `More articles`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const kind_none_match = () => `Nothing matches these filters.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const kind_none_match_short = () => `Nothing matches`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const kind_clear_filters = () => `Clear the filters`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const kind_all_topics = () => `All topics`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const kind_topics = () => `Topics`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const kind_topics_one = () => `1 topic`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const kind_topics_other = (params) => `${params.count} topics`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const kind_panel_label = () => `Topics and filters`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const kind_filters = () => `Filters`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const kind_filters_on = (params) => `Filters, ${params.count} on`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const kind_clear = () => `Clear`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const kind_done = () => `Done`


/**
 * @param {{ what: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const kind_show_results = (params) => `Show ${params.what}`


/**
 * @param {{ shown: NonNullable<unknown>, all: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const kind_showing = (params) => `Showing ${params.shown} of ${params.all}`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const kind_show_more = (params) => `Show ${params.count} more`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const kind_who = () => `Who can play it`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const kind_who_open = () => `Open to me`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const kind_who_member = () => `For members`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const kind_who_buy = () => `To buy`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const kind_len = () => `Length`


/**
 * @param {{ min: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const kind_len_short = (params) => `Under ${params.min} min`


/**
 * @param {{ from: NonNullable<unknown>, to: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const kind_len_mid = (params) => `${params.from} to ${params.to} min`


/**
 * @param {{ min: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const kind_len_long = (params) => `Over ${params.min} min`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const kind_ord = () => `Order`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const kind_ord_new = () => `Newest`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const kind_ord_old = () => `Oldest`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const kind_ord_short = () => `Shortest`


/**
 * @param {{ org: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const topic_kicker = (params) => `A topic at ${params.org}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const topic_more = () => `More`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const topic_less = () => `Less`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const topic_start_here = () => `Start here`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const topic_carry_on = () => `Carry on`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const topic_also_under_way = () => `Also under way:`


/**
 * @param {{ done: NonNullable<unknown>, total: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const topic_you_are_in = (params) => `You are in it: ${params.done} of ${params.total} practices`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const topic_some_for_members = (params) => `${params.count} for members`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const topic_members_all = () => `Everything in it opens with a membership.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const topic_members_rest = () => `The rest of it opens with a membership.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const topic_see_membership = () => `See membership`


/**
 * @param {{ price: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const topic_buy_for = (params) => `Buy for ${params.price}`


/**
 * @param {{ pieces: NonNullable<unknown>, mix: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const topic_facts_mix = (params) => `${params.pieces} (${params.mix})`


/**
 * @param {{ what: NonNullable<unknown>, portals: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const topic_facts_portals = (params) => `${params.what} and ${params.portals}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const topic_portals_one = () => `1 portal`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const topic_portals_other = (params) => `${params.count} portals`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const topic_nothing_yet = () => `Nothing in it yet.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const topic_go_deeper = () => `Go deeper`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const topic_portal_for = () => `The portal for this topic`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const topic_more_portals_one = () => `Another portal in it`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const topic_more_portals_other = (params) => `${params.count} more portals in it`


/**
 * @param {{ stages: NonNullable<unknown>, practices: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const topic_portal_meta = (params) => `${params.stages}, ${params.practices}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const topic_stages_one = () => `1 stage`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const topic_stages_other = (params) => `${params.count} stages`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const topic_practices_one = () => `1 practice`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const topic_practices_other = (params) => `${params.count} practices`


/**
 * @param {{ org: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const topic_picked = (params) => `Picked by ${params.org}`


/**
 * @param {{ topic: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const topic_new_in = (params) => `New in ${params.topic}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const topic_makers = () => `Who makes it`


/**
 * @param {{ people: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const topic_makers_line = (params) => `${params.people}. Tap one to see only their work below.`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const topic_people_other = (params) => `${params.count} people`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const topic_maker_here_one = () => `1 piece here`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const topic_maker_here_other = (params) => `${params.count} pieces here`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const topic_solo_one = () => `The piece here is theirs.`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const topic_solo_other = (params) => `All ${params.count} pieces here are theirs.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const topic_their_page = () => `Their page`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const topic_all_makers = (params) => `All ${params.count} makers`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const topic_fewer_makers = () => `Fewer`


/**
 * @param {{ topic: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const topic_everything = (params) => `Everything in ${params.topic}`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const topic_narrow = () => `Narrow it`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const topic_kind_all = () => `All`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const topic_kind_video = () => `Videos`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const topic_kind_audio = () => `Recordings`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const topic_kind_written = () => `Articles`


/**
 * @param {{ name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const topic_by = (params) => `By ${params.name}`


/**
 * @param {{ name: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const topic_by_clear = (params) => `Made by ${params.name}: show everyone’s`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const topic_none_match = () => `Nothing in it matches.`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const topic_others = () => `Other topics`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const topic_jumps_label = () => `On this page`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const topic_jump_portals = () => `Portals`


/**
 * 
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const topic_jump_makers = () => `Makers`


/**
 * @param {{ count: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const topic_jump_all = (params) => `Everything, ${params.count}`


/**
 * @param {{ topic: NonNullable<unknown> }} params
 * @returns {string}
 */
/* @__NO_SIDE_EFFECTS__ */
export const topic_search = (params) => `Search ${params.topic}`
