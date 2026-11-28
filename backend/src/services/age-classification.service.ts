// backend/src/services/age-classification.service.ts
import { getPrismaClient } from "../config/prisma";
import { logger } from "../utils/logger";

// =============================================================================
// AGE CLASSIFICATION CONTRACTS & ENUMERATIONS
// =============================================================================

export type AgeClassification = "ADULT" | "MINOR" | "AGE_UNKNOWN";

export interface AgeClassificationResult {
  classification: AgeClassification;
  age: number | null;
  isAdult: boolean | null;
  isMinor: boolean | null;
  dobProvided: boolean;
  dobFormatted: string | null; // "YYYY-MM-DD"
}

export interface DobValidationResult {
  isValid: boolean;
  parsedDate: Date | null;
  formattedDate: string | null; // "YYYY-MM-DD"
  error?: string;
}

// =============================================================================
// AUTHORITATIVE AGE CLASSIFICATION SERVICE
// =============================================================================

export class AgeClassificationService {
  public static readonly ADULT_AGE_THRESHOLD = 18;
  public static readonly MIN_VALID_YEAR = 1900; // Reasonable upper boundary for human age (~126 years)

  private static testDobStore = new Map<string, Date | string>();

  public static setTestUserDob(userId: string, dob: Date | string): void {
    this.testDobStore.set(userId, dob);
  }

  public static hasTestUser(userId: string): boolean {
    return this.testDobStore.has(userId);
  }

  public static clearTestDobs(): void {
    this.testDobStore.clear();
  }

  /**
   * Checks if a given calendar year is a Gregorian leap year.
   */
  public static isLeapYear(year: number): boolean {
    return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  }

  /**
   * Returns the exact number of days in a given calendar month of a given year.
   * Month is 1-indexed (1 = January, 12 = December).
   */
  public static getDaysInMonth(year: number, month: number): number {
    switch (month) {
      case 2:
        return this.isLeapYear(year) ? 29 : 28;
      case 4:
      case 6:
      case 9:
      case 11:
        return 30;
      default:
        return 31;
    }
  }

  /**
   * Formats a Date or date string into a clean calendar date "YYYY-MM-DD".
   * Avoids timezone shifting by extracting pure UTC calendar year, month, and day.
   */
  public static formatCalendarDate(date: Date | string | null | undefined): string | null {
    if (!date) return null;

    if (typeof date === "string") {
      const match = date.trim().match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
      if (match) {
        const y = match[1];
        const m = match[2].padStart(2, "0");
        const d = match[3].padStart(2, "0");
        return `${y}-${m}-${d}`;
      }
      const parsed = new Date(date);
      if (isNaN(parsed.getTime())) return null;
      date = parsed;
    }

    if (date instanceof Date) {
      if (isNaN(date.getTime())) return null;
      const y = date.getUTCFullYear();
      const m = String(date.getUTCMonth() + 1).padStart(2, "0");
      const d = String(date.getUTCDate()).padStart(2, "0");
      return `${y}-${m}-${d}`;
    }

    return null;
  }

  /**
   * Authoritative backend validation of a Date of Birth value.
   * Rejects:
   *  - Missing or empty strings (when validating a supplied value)
   *  - Malformed formats (must parse as YYYY-MM-DD)
   *  - Impossible calendar dates (e.g. 2021-02-29, 2024-04-31)
   *  - Future calendar dates relative to referenceDate (default UTC NOW)
   *  - Dates older than MIN_VALID_YEAR (1900)
   */
  public static validateDateOfBirth(
    rawDob: unknown,
    referenceDate?: Date
  ): DobValidationResult {
    if (rawDob === null || rawDob === undefined || rawDob === "") {
      return {
        isValid: false,
        parsedDate: null,
        formattedDate: null,
        error: "Date of birth cannot be empty",
      };
    }

    let dateStr = "";
    if (typeof rawDob === "string") {
      dateStr = rawDob.trim();
    } else if (rawDob instanceof Date) {
      if (isNaN(rawDob.getTime())) {
        return {
          isValid: false,
          parsedDate: null,
          formattedDate: null,
          error: "Invalid date object provided",
        };
      }
      dateStr = this.formatCalendarDate(rawDob) || "";
    } else {
      return {
        isValid: false,
        parsedDate: null,
        formattedDate: null,
        error: "Date of birth must be a string in YYYY-MM-DD format",
      };
    }

    // Match YYYY-MM-DD strictly
    const match = dateStr.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
    if (!match) {
      return {
        isValid: false,
        parsedDate: null,
        formattedDate: null,
        error: "Date of birth must follow the format YYYY-MM-DD",
      };
    }

    const year = parseInt(match[1], 10);
    const month = parseInt(match[2], 10);
    const day = parseInt(match[3], 10);

    // 1. Month validation (1 - 12)
    if (month < 1 || month > 12) {
      return {
        isValid: false,
        parsedDate: null,
        formattedDate: null,
        error: `Invalid month: ${month}. Month must be between 1 and 12`,
      };
    }

    // 2. Day validation for the specific month/year
    const maxDays = this.getDaysInMonth(year, month);
    if (day < 1 || day > maxDays) {
      if (month === 2 && day === 29 && !this.isLeapYear(year)) {
        return {
          isValid: false,
          parsedDate: null,
          formattedDate: null,
          error: `February 29 is not a valid date in non-leap year ${year}`,
        };
      }
      return {
        isValid: false,
        parsedDate: null,
        formattedDate: null,
        error: `Invalid day: ${day}. Month ${month} in year ${year} has ${maxDays} days`,
      };
    }

    // 3. Minimum year boundary check
    if (year < this.MIN_VALID_YEAR) {
      return {
        isValid: false,
        parsedDate: null,
        formattedDate: null,
        error: `Year of birth cannot be earlier than ${this.MIN_VALID_YEAR}`,
      };
    }

    // 4. Future date check relative to reference date (UTC)
    const ref = referenceDate || new Date();
    const refYear = ref.getUTCFullYear();
    const refMonth = ref.getUTCMonth() + 1;
    const refDay = ref.getUTCDate();

    const isFuture =
      year > refYear ||
      (year === refYear && month > refMonth) ||
      (year === refYear && month === refMonth && day > refDay);

    if (isFuture) {
      return {
        isValid: false,
        parsedDate: null,
        formattedDate: null,
        error: "Date of birth cannot be in the future",
      };
    }

    const formattedDate = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
    const parsedDate = new Date(Date.UTC(year, month - 1, day));

    return {
      isValid: true,
      parsedDate,
      formattedDate,
    };
  }

  /**
   * Authoritative backend server-side age calculation and adult/minor classification.
   *
   * Calendar Birthday Calculation Rules:
   * 1. Calendar-based calculation: (currentYear - birthYear), decremented by 1 if birthday has not occurred yet this year.
   * 2. Leap Year Birthday Policy (February 29):
   *    - In a leap year, the birthday occurs on February 29.
   *    - In a non-leap year (which lacks Feb 29), by common civil law convention (India/UK/US),
   *      the individual attains their new age on March 1. On Feb 28 of a non-leap year, they have not yet turned a year older.
   * 3. Age 18 Boundary:
   *    - Exact 18th birthday: age === 18, isAdult === true, classification === "ADULT".
   *    - Day before 18th birthday: age === 17, isMinor === true, classification === "MINOR".
   *    - Day after 18th birthday: age === 18, isAdult === true, classification === "ADULT".
   * 4. Missing / Invalid DOB:
   *    - classification === "AGE_UNKNOWN", age === null, isAdult === null, isMinor === null, dobProvided === false.
   *
   * Invariant: Never trusts client-supplied age, isAdult, isMinor, or classification claims.
   */
  public static calculateAge(
    dob: string | Date | null | undefined,
    referenceDate?: Date
  ): AgeClassificationResult {
    if (!dob) {
      return {
        classification: "AGE_UNKNOWN",
        age: null,
        isAdult: null,
        isMinor: null,
        dobProvided: false,
        dobFormatted: null,
      };
    }

    const validation = this.validateDateOfBirth(dob, referenceDate);
    if (!validation.isValid || !validation.formattedDate) {
      return {
        classification: "AGE_UNKNOWN",
        age: null,
        isAdult: null,
        isMinor: null,
        dobProvided: false,
        dobFormatted: null,
      };
    }

    const [bYearStr, bMonthStr, bDayStr] = validation.formattedDate.split("-");
    const birthYear = parseInt(bYearStr, 10);
    const birthMonth = parseInt(bMonthStr, 10);
    const birthDay = parseInt(bDayStr, 10);

    const ref = referenceDate || new Date();
    const refYear = ref.getUTCFullYear();
    const refMonth = ref.getUTCMonth() + 1;
    const refDay = ref.getUTCDate();

    // Determine effective birthday month & day for the current reference year
    let effectiveBirthMonth = birthMonth;
    let effectiveBirthDay = birthDay;

    // Leap-year rule for February 29 babies:
    if (birthMonth === 2 && birthDay === 29) {
      if (!this.isLeapYear(refYear)) {
        // In non-leap years, observed on March 1
        effectiveBirthMonth = 3;
        effectiveBirthDay = 1;
      } else {
        // In leap years, observed on February 29
        effectiveBirthMonth = 2;
        effectiveBirthDay = 29;
      }
    }

    // Determine if birthday has occurred on or before reference date in reference year
    let hasHadBirthdayThisYear = false;
    if (refMonth > effectiveBirthMonth) {
      hasHadBirthdayThisYear = true;
    } else if (refMonth === effectiveBirthMonth) {
      hasHadBirthdayThisYear = refDay >= effectiveBirthDay;
    }

    let age = refYear - birthYear;
    if (!hasHadBirthdayThisYear) {
      age -= 1;
    }

    // Defensive clamp to prevent negative age in case of edge reference shifts
    age = Math.max(0, age);

    const isAdult = age >= this.ADULT_AGE_THRESHOLD;
    const isMinor = age < this.ADULT_AGE_THRESHOLD;
    const classification: AgeClassification = isAdult ? "ADULT" : "MINOR";

    return {
      classification,
      age,
      isAdult,
      isMinor,
      dobProvided: true,
      dobFormatted: validation.formattedDate,
    };
  }

  /**
   * Retrieves authoritative user age classification directly from the database.
   * Reads from canonical public.user_profiles.date_of_birth.
   */
  public static async getUserAgeClassification(
    userId: string,
    referenceDate?: Date
  ): Promise<AgeClassificationResult> {
    if (this.testDobStore.has(userId)) {
      return this.calculateAge(this.testDobStore.get(userId) || null, referenceDate);
    }

    try {
      const prisma = getPrismaClient();
      const profile = await prisma.user_profiles.findUnique({
        where: { user_id: userId },
        select: { date_of_birth: true },
      });

      return this.calculateAge(profile?.date_of_birth || null, referenceDate);
    } catch (err: any) {
      logger.error(`[AgeClassificationService] Error fetching DOB for user ${userId}:`, err.message || err);
      return {
        classification: "AGE_UNKNOWN",
        age: null,
        isAdult: null,
        isMinor: null,
        dobProvided: false,
        dobFormatted: null,
      };
    }
  }
}
