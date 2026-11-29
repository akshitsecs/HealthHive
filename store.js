/* ==========================================
   HEALTHHIVE — SHARED DATA & UTILITIES (store.js)
   ========================================== */

(function (global) {
    "use strict";

    const STORAGE_KEY = "healthhive_appointments";
    const LEGACY_STORAGE_KEY = "appointments";
    const COUNTER_KEY = "healthhive_token_counter";
    const ADMIN_SESSION_KEY = "adminLoggedIn";

    const MAX_SLOT_CAPACITY = 5;
    const AVG_CONSULT_MINUTES = 15;
    const MAX_ADVANCE_DAYS = 4;

    const DEPARTMENTS = [
        "Cardiology",
        "Neurology",
        "Orthopedics",
        "General Medicine"
    ];

    const DOCTORS_BY_DEPARTMENT = {
        "Cardiology": ["Dr. Sharma", "Dr. Mehta"],
        "Neurology": ["Dr. Verma", "Dr. Kapoor"],
        "Orthopedics": ["Dr. Gupta", "Dr. Malhotra"],
        "General Medicine": ["Dr. Singh", "Dr. Patel"]
    };

    const TIME_SLOTS = [
        "09:00", "09:30",
        "10:00", "10:30",
        "11:00", "11:30",
        "12:00", "12:30",
        "13:00", "13:30",
        "14:00", "14:30",
        "15:00", "15:30",
        "16:00", "16:30",
        "17:00", "17:30",
        "18:00"
    ];

    /* ------------------------------------------
       SAFE LOCALSTORAGE ACCESS
       ------------------------------------------ */

    function getAppointments() {
        try {
            let raw = localStorage.getItem(STORAGE_KEY);

            // Migrate seamlessly if data exists under the old "appointments" key
            if (!raw && localStorage.getItem(LEGACY_STORAGE_KEY)) {
                raw = localStorage.getItem(LEGACY_STORAGE_KEY);
                localStorage.setItem(STORAGE_KEY, raw);
            }

            if (!raw) return [];
            const parsed = JSON.parse(raw);
            return Array.isArray(parsed) ? parsed : [];
        } catch (err) {
            console.error("Failed to parse appointments from LocalStorage:", err);
            return [];
        }
    }

    function saveAppointments(appointments) {
        try {
            localStorage.setItem(STORAGE_KEY, JSON.stringify(appointments));
            return true;
        } catch (err) {
            console.error("Failed to save appointments to LocalStorage:", err);
            return false;
        }
    }

    function generateToken() {
        const appointments = getAppointments();
        let highestExisting = 0;

        appointments.forEach(function (apt) {
            const match = String(apt.token || "").match(/\d+/);
            if (match) {
                const num = parseInt(match[0], 10);
                if (num > highestExisting) highestExisting = num;
            }
        });

        let savedCounter = parseInt(localStorage.getItem(COUNTER_KEY) || "0", 10);
        if (Number.isNaN(savedCounter)) savedCounter = 0;

        const nextNumber = Math.max(highestExisting, savedCounter) + 1;
        localStorage.setItem(COUNTER_KEY, String(nextNumber));

        return "HH" + String(nextNumber).padStart(3, "0");
    }

    function resetAllAppointments() {
        localStorage.removeItem(STORAGE_KEY);
        localStorage.removeItem(LEGACY_STORAGE_KEY);
        localStorage.removeItem(COUNTER_KEY);
    }

    /* ------------------------------------------
       DATE & TIME UTILITIES
       ------------------------------------------ */

    function formatDateISO(dateObj) {
        const year = dateObj.getFullYear();
        const month = String(dateObj.getMonth() + 1).padStart(2, "0");
        const day = String(dateObj.getDate()).padStart(2, "0");
        return year + "-" + month + "-" + day;
    }

    function getTodayISO() {
        return formatDateISO(new Date());
    }

    function getMaxDateISO() {
        const maxDate = new Date();
        maxDate.setDate(maxDate.getDate() + MAX_ADVANCE_DAYS);
        return formatDateISO(maxDate);
    }

    function formatDateDisplay(isoDate) {
        if (!isoDate) return "-";
        const parts = isoDate.split("-").map(Number);
        if (parts.length !== 3) return isoDate;
        const dt = new Date(parts[0], parts[1] - 1, parts[2]);
        return dt.toLocaleDateString(undefined, {
            day: "2-digit",
            month: "short",
            year: "numeric"
        });
    }

    function formatTime12Hour(time24) {
        if (!time24 || !time24.includes(":")) return time24 || "-";
        const parts = time24.split(":").map(Number);
        const hour24 = parts[0];
        const minutes = parts[1];
        const period = hour24 >= 12 ? "PM" : "AM";
        const hour12 = hour24 % 12 === 0 ? 12 : hour24 % 12;
        return String(hour12).padStart(2, "0") + ":" + String(minutes).padStart(2, "0") + " " + period;
    }

    function isSlotInPast(isoDate, time24) {
        if (!isoDate || !time24) return false;
        const today = getTodayISO();
        if (isoDate < today) return true;
        if (isoDate > today) return false;

        const now = new Date();
        const parts = time24.split(":").map(Number);
        const slotDate = new Date(
            now.getFullYear(),
            now.getMonth(),
            now.getDate(),
            parts[0],
            parts[1],
            0,
            0
        );
        return slotDate <= now;
    }

    function compareAppointments(a, b) {
        const dateCmp = String(a.date || "").localeCompare(String(b.date || ""));
        if (dateCmp !== 0) return dateCmp;

        const timeCmp = String(a.time || "").localeCompare(String(b.time || ""));
        if (timeCmp !== 0) return timeCmp;

        return String(a.createdAt || a.token || "").localeCompare(
            String(b.createdAt || b.token || "")
        );
    }

    /* ------------------------------------------
       QUEUE & CAPACITY CALCULATIONS
       ------------------------------------------ */

    function getSlotBookedCount(appointments, department, date, time) {
        return appointments.filter(function (apt) {
            return (
                apt.department === department &&
                apt.date === date &&
                apt.time === time &&
                apt.status !== "Cancelled"
            );
        }).length;
    }

    function getDepartmentQueue(appointments, department, filterDate) {
        return appointments
            .filter(function (apt) {
                const matchesDept = apt.department === department;
                const matchesStatus = apt.status === "Waiting";
                const matchesDate = !filterDate || apt.date === filterDate;
                return matchesDept && matchesStatus && matchesDate;
            })
            .sort(compareAppointments);
    }

    function getCurrentlyServing(appointments, department, filterDate) {
        return appointments.find(function (apt) {
            const matchesDept = apt.department === department;
            const matchesStatus = apt.status === "In Progress";
            const matchesDate = !filterDate || apt.date === filterDate;
            return matchesDept && matchesStatus && matchesDate;
        }) || null;
    }

    function getQueueStatusForAppointment(appointments, appointment) {
        if (appointment.status === "In Progress") {
            return {
                positionText: "Now being attended",
                waitingText: "Please proceed to the doctor's room",
                aheadCount: 0
            };
        }
        if (appointment.status === "Completed") {
            return {
                positionText: "Completed",
                waitingText: "Consultation finished",
                aheadCount: 0
            };
        }
        if (appointment.status === "Cancelled") {
            return {
                positionText: "Cancelled",
                waitingText: "Not applicable",
                aheadCount: 0
            };
        }

        // Queue is scoped to same department and same appointment date, sorted chronologically
        const waitingSameDay = getDepartmentQueue(
            appointments,
            appointment.department,
            appointment.date
        );
        const queueIndex = waitingSameDay.findIndex(function (a) {
            return a.token === appointment.token;
        });

        const someoneInProgress = Boolean(
            getCurrentlyServing(appointments, appointment.department, appointment.date)
        );

        const position = queueIndex >= 0 ? queueIndex + 1 : 1;
        const patientsAhead = (position - 1) + (someoneInProgress ? 1 : 0);
        const estimatedMinutes = patientsAhead * AVG_CONSULT_MINUTES;

        let waitingText;
        if (estimatedMinutes === 0) {
            waitingText = "You are next in queue";
        } else {
            waitingText = "~" + estimatedMinutes + " minutes (" + patientsAhead + " ahead)";
        }

        return {
            positionText: "#" + position + " in " + appointment.department,
            waitingText: waitingText,
            aheadCount: patientsAhead
        };
    }

    /* ------------------------------------------
       ADMIN AUTH HELPERS
       ------------------------------------------ */

    function isAdminLoggedIn() {
        return sessionStorage.getItem(ADMIN_SESSION_KEY) === "true";
    }

    function loginAdmin() {
        sessionStorage.setItem(ADMIN_SESSION_KEY, "true");
    }

    function logoutAdmin() {
        sessionStorage.removeItem(ADMIN_SESSION_KEY);
        window.location.href = "login.html";
    }

    function requireAdminAuth() {
        if (!isAdminLoggedIn()) {
            window.location.href = "login.html";
            return false;
        }
        return true;
    }

    /* ------------------------------------------
       CSV EXPORT
       ------------------------------------------ */

    function escapeCSV(value) {
        const str = String(value == null ? "" : value);
        if (str.includes(",") || str.includes('"') || str.includes("\n")) {
            return '"' + str.replace(/"/g, '""') + '"';
        }
        return str;
    }

    function exportAppointmentsCSV(appointments, filename) {
        const headers = [
            "Token",
            "Patient Name",
            "Email",
            "Phone",
            "Department",
            "Doctor",
            "Date",
            "Time",
            "Status"
        ];

        const rows = appointments.map(function (apt) {
            return [
                apt.token,
                apt.patientName,
                apt.email,
                apt.phone,
                apt.department,
                apt.doctor,
                apt.date,
                formatTime12Hour(apt.time),
                apt.status
            ]
                .map(escapeCSV)
                .join(",");
        });

        const csvContent = [headers.join(",")].concat(rows).join("\n");
        const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
        const url = URL.createObjectURL(blob);

        const link = document.createElement("a");
        link.href = url;
        link.download = filename || "healthhive-appointments.csv";
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        URL.revokeObjectURL(url);
    }

    /* ------------------------------------------
       SHARED UI HELPERS
       ------------------------------------------ */

    function createStatusBadge(status) {
        const span = document.createElement("span");
        const slug = String(status || "unknown").toLowerCase().replace(/\s+/g, "-");
        span.className = "status-badge status-" + slug;
        span.textContent = status || "Unknown";
        return span;
    }

    function showToast(message, type) {
        let container = document.getElementById("toastContainer");
        if (!container) {
            container = document.createElement("div");
            container.id = "toastContainer";
            container.className = "toast-container";
            container.setAttribute("aria-live", "polite");
            document.body.appendChild(container);
        }

        const toast = document.createElement("div");
        toast.className = "toast toast-" + (type || "info");
        toast.textContent = message;
        container.appendChild(toast);

        setTimeout(function () {
            toast.style.opacity = "0";
            toast.style.transition = "opacity 0.25s ease";
            setTimeout(function () {
                if (toast.parentNode) toast.parentNode.removeChild(toast);
            }, 260);
        }, 3200);
    }

    global.HealthHive = {
        STORAGE_KEY: STORAGE_KEY,
        MAX_SLOT_CAPACITY: MAX_SLOT_CAPACITY,
        AVG_CONSULT_MINUTES: AVG_CONSULT_MINUTES,
        MAX_ADVANCE_DAYS: MAX_ADVANCE_DAYS,
        DEPARTMENTS: DEPARTMENTS,
        DOCTORS_BY_DEPARTMENT: DOCTORS_BY_DEPARTMENT,
        TIME_SLOTS: TIME_SLOTS,

        getAppointments: getAppointments,
        saveAppointments: saveAppointments,
        generateToken: generateToken,
        resetAllAppointments: resetAllAppointments,
        exportAppointmentsCSV: exportAppointmentsCSV,

        formatDateISO: formatDateISO,
        getTodayISO: getTodayISO,
        getMaxDateISO: getMaxDateISO,
        formatDateDisplay: formatDateDisplay,
        formatTime12Hour: formatTime12Hour,
        isSlotInPast: isSlotInPast,
        compareAppointments: compareAppointments,

        getSlotBookedCount: getSlotBookedCount,
        getDepartmentQueue: getDepartmentQueue,
        getCurrentlyServing: getCurrentlyServing,
        getQueueStatusForAppointment: getQueueStatusForAppointment,

        isAdminLoggedIn: isAdminLoggedIn,
        loginAdmin: loginAdmin,
        logoutAdmin: logoutAdmin,
        requireAdminAuth: requireAdminAuth,

        createStatusBadge: createStatusBadge,
        showToast: showToast
    };
})(window);
