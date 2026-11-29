/* ==========================================
   HEALTHHIVE — APPOINTMENT BOOKING (booking.js)
   ========================================== */

(function () {
    "use strict";

    const HH = window.HealthHive;

    const appointmentForm = document.getElementById("appointmentForm");
    const formError = document.getElementById("formError");
    const patientNameInput = document.getElementById("patientName");
    const emailInput = document.getElementById("email");
    const phoneInput = document.getElementById("phone");
    const departmentSelect = document.getElementById("department");
    const doctorSelect = document.getElementById("doctor");
    const dateInput = document.getElementById("date");
    const dateHint = document.getElementById("dateHint");
    const timeSelect = document.getElementById("time");
    const slotHint = document.getElementById("slotHint");

    const confirmationCard = document.getElementById("confirmationCard");
    const confirmedTokenEl = document.getElementById("confirmedToken");
    const confirmationDetailsEl = document.getElementById("confirmationDetails");
    const trackNowLink = document.getElementById("trackNowLink");
    const copyTokenBtn = document.getElementById("copyTokenBtn");
    const bookAnotherBtn = document.getElementById("bookAnotherBtn");

    let lastBookedToken = "";

    /* ------------------------------------------
       INITIALIZATION
       ------------------------------------------ */

    function initDepartments() {
        HH.DEPARTMENTS.forEach(function (dept) {
            const option = document.createElement("option");
            option.value = dept;
            option.textContent = dept;
            departmentSelect.appendChild(option);
        });
    }

    function initDateRange() {
        const minDate = HH.getTodayISO();
        const maxDate = HH.getMaxDateISO();

        dateInput.min = minDate;
        dateInput.max = maxDate;
        dateInput.value = minDate;

        dateHint.textContent =
            "Available: " + HH.formatDateDisplay(minDate) +
            " to " + HH.formatDateDisplay(maxDate);
    }

    function populateDoctors(department) {
        doctorSelect.replaceChildren();

        if (!department || !HH.DOCTORS_BY_DEPARTMENT[department]) {
            const placeholder = document.createElement("option");
            placeholder.value = "";
            placeholder.textContent = "Choose Department First";
            doctorSelect.appendChild(placeholder);
            doctorSelect.disabled = true;
            return;
        }

        doctorSelect.disabled = false;

        const defaultOption = document.createElement("option");
        defaultOption.value = "";
        defaultOption.textContent = "Choose Doctor";
        doctorSelect.appendChild(defaultOption);

        HH.DOCTORS_BY_DEPARTMENT[department].forEach(function (doctor) {
            const option = document.createElement("option");
            option.value = doctor;
            option.textContent = doctor;
            doctorSelect.appendChild(option);
        });
    }

    function populateTimeSlots() {
        const selectedDept = departmentSelect.value;
        const selectedDate = dateInput.value;
        const previousSelection = timeSelect.value;
        const appointments = HH.getAppointments();

        timeSelect.replaceChildren();

        const defaultOption = document.createElement("option");
        defaultOption.value = "";
        defaultOption.textContent = "Select Appointment Time";
        timeSelect.appendChild(defaultOption);

        let availableSlotCount = 0;

        HH.TIME_SLOTS.forEach(function (slot) {
            const option = document.createElement("option");
            option.value = slot;

            const label12 = HH.formatTime12Hour(slot);
            const isPast = selectedDate ? HH.isSlotInPast(selectedDate, slot) : false;

            if (isPast) {
                option.textContent = label12 + " — Time Passed";
                option.disabled = true;
            } else if (selectedDept && selectedDate) {
                const booked = HH.getSlotBookedCount(appointments, selectedDept, selectedDate, slot);
                const remaining = HH.MAX_SLOT_CAPACITY - booked;

                if (remaining <= 0) {
                    option.textContent = label12 + " — Full (5/5)";
                    option.disabled = true;
                } else {
                    option.textContent =
                        label12 + " (" + remaining + " " + (remaining === 1 ? "spot" : "spots") + " left)";
                    availableSlotCount++;
                }
            } else {
                option.textContent = label12;
                availableSlotCount++;
            }

            timeSelect.appendChild(option);
        });

        // Restore prior selection if still valid and enabled
        if (previousSelection) {
            const matching = Array.from(timeSelect.options).find(function (opt) {
                return opt.value === previousSelection && !opt.disabled;
            });
            if (matching) timeSelect.value = previousSelection;
        }

        if (selectedDate === HH.getTodayISO() && availableSlotCount === 0) {
            slotHint.textContent =
                "No remaining slots for today. Please choose tomorrow or another date.";
        } else {
            slotHint.textContent =
                "Max " + HH.MAX_SLOT_CAPACITY + " patients per 30-minute slot per department.";
        }
    }

    function applyQueryPreselection() {
        const params = new URLSearchParams(window.location.search);
        const deptParam = params.get("department");
        if (deptParam && HH.DEPARTMENTS.includes(deptParam)) {
            departmentSelect.value = deptParam;
            populateDoctors(deptParam);
        }
    }

    /* ------------------------------------------
       ERROR & CONFIRMATION UI
       ------------------------------------------ */

    function showError(message) {
        formError.textContent = message;
        formError.hidden = false;
        formError.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }

    function clearError() {
        formError.textContent = "";
        formError.hidden = true;
    }

    function showConfirmation(appointment) {
        lastBookedToken = appointment.token;
        confirmedTokenEl.textContent = appointment.token;
        trackNowLink.href = "track.html?token=" + encodeURIComponent(appointment.token);

        confirmationDetailsEl.replaceChildren();
        const items = [
            ["Patient Name", appointment.patientName],
            ["Department", appointment.department],
            ["Doctor", appointment.doctor],
            ["Date", HH.formatDateDisplay(appointment.date)],
            ["Time", HH.formatTime12Hour(appointment.time)],
            ["Phone", appointment.phone]
        ];

        items.forEach(function (pair) {
            const wrapper = document.createElement("div");
            const dt = document.createElement("dt");
            const dd = document.createElement("dd");
            dt.textContent = pair[0];
            dd.textContent = pair[1];
            wrapper.appendChild(dt);
            wrapper.appendChild(dd);
            confirmationDetailsEl.appendChild(wrapper);
        });

        appointmentForm.hidden = true;
        confirmationCard.hidden = false;
        confirmationCard.scrollIntoView({ behavior: "smooth", block: "start" });
    }

    /* ------------------------------------------
       FORM SUBMISSION & VALIDATION
       ------------------------------------------ */

    function handleBookingSubmit(event) {
        event.preventDefault();
        clearError();

        const patientName = patientNameInput.value.trim();
        const email = emailInput.value.trim();
        const phone = phoneInput.value.trim();
        const department = departmentSelect.value;
        const doctor = doctorSelect.value;
        const date = dateInput.value;
        const time = timeSelect.value;

        if (patientName.length < 2) {
            showError("Please enter the patient's full name (at least 2 characters).");
            patientNameInput.focus();
            return;
        }

        if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
            showError("Please enter a valid email address.");
            emailInput.focus();
            return;
        }

        if (!/^[0-9]{10}$/.test(phone)) {
            showError("Please enter a valid 10-digit phone number (digits only).");
            phoneInput.focus();
            return;
        }

        if (!HH.DEPARTMENTS.includes(department)) {
            showError("Please select a valid department.");
            departmentSelect.focus();
            return;
        }

        const validDoctors = HH.DOCTORS_BY_DEPARTMENT[department] || [];
        if (!validDoctors.includes(doctor)) {
            showError("Please select a doctor from the chosen department.");
            doctorSelect.focus();
            return;
        }

        const minDate = HH.getTodayISO();
        const maxDate = HH.getMaxDateISO();
        if (!date || date < minDate || date > maxDate) {
            showError(
                "Appointment date must be between " +
                HH.formatDateDisplay(minDate) + " and " +
                HH.formatDateDisplay(maxDate) + "."
            );
            dateInput.focus();
            return;
        }

        if (!HH.TIME_SLOTS.includes(time)) {
            showError("Please select a valid 30-minute slot between 9:00 AM and 6:00 PM.");
            timeSelect.focus();
            return;
        }

        if (HH.isSlotInPast(date, time)) {
            showError("This time slot has already passed for today. Please choose an upcoming slot.");
            populateTimeSlots();
            timeSelect.focus();
            return;
        }

        const appointments = HH.getAppointments();

        // Prevent duplicate booking for the same patient in the same department/date/time
        const duplicate = appointments.find(function (apt) {
            const sameContact =
                apt.phone === phone ||
                apt.email.toLowerCase() === email.toLowerCase();
            return (
                sameContact &&
                apt.department === department &&
                apt.date === date &&
                apt.time === time &&
                apt.status !== "Cancelled"
            );
        });

        if (duplicate) {
            showError(
                "You already have an active appointment (" + duplicate.token +
                ") for " + department + " on " + HH.formatDateDisplay(date) +
                " at " + HH.formatTime12Hour(time) + "."
            );
            return;
        }

        // Check per-department 30-minute slot capacity
        const slotCount = HH.getSlotBookedCount(appointments, department, date, time);
        if (slotCount >= HH.MAX_SLOT_CAPACITY) {
            showError(
                "Sorry, the " + HH.formatTime12Hour(time) + " slot is full for " +
                department + ". Please pick another time."
            );
            populateTimeSlots();
            return;
        }

        const nowIso = new Date().toISOString();
        const appointment = {
            id: "apt_" + Date.now(),
            token: HH.generateToken(),
            patientName: patientName,
            email: email,
            phone: phone,
            department: department,
            doctor: doctor,
            date: date,
            time: time,
            status: "Waiting",
            createdAt: nowIso,
            updatedAt: nowIso
        };

        appointments.push(appointment);
        HH.saveAppointments(appointments);

        // Reset form and dynamic dropdown states cleanly
        appointmentForm.reset();
        initDateRange();
        populateDoctors("");
        populateTimeSlots();

        showConfirmation(appointment);
        HH.showToast("Appointment booked! Token: " + appointment.token, "success");
    }

    /* ------------------------------------------
       EVENT LISTENERS
       ------------------------------------------ */

    departmentSelect.addEventListener("change", function () {
        populateDoctors(departmentSelect.value);
        populateTimeSlots();
    });

    dateInput.addEventListener("change", populateTimeSlots);
    appointmentForm.addEventListener("submit", handleBookingSubmit);

    // Strip non-digit characters as the user types a phone number
    phoneInput.addEventListener("input", function () {
        phoneInput.value = phoneInput.value.replace(/\D/g, "").slice(0, 10);
    });

    copyTokenBtn.addEventListener("click", function () {
        if (!lastBookedToken) return;
        if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(lastBookedToken).then(function () {
                HH.showToast("Token " + lastBookedToken + " copied to clipboard!", "success");
            });
        } else {
            HH.showToast("Your token is " + lastBookedToken, "info");
        }
    });

    bookAnotherBtn.addEventListener("click", function () {
        confirmationCard.hidden = true;
        appointmentForm.hidden = false;
        populateTimeSlots();
        patientNameInput.focus();
    });

    // Live slot count refresh if appointments change in another tab
    window.addEventListener("storage", function (e) {
        if (e.key === HH.STORAGE_KEY) {
            populateTimeSlots();
        }
    });

    // Run startup setup
    initDepartments();
    initDateRange();
    applyQueryPreselection();
    populateTimeSlots();
})();
