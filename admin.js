/* ==========================================
   HEALTHHIVE — ADMIN DASHBOARD (admin.js)
   ========================================== */

(function () {
    "use strict";

    const HH = window.HealthHive;

    // Enforce admin authentication immediately
    if (!HH.requireAdminAuth()) return;

    const totalEl = document.getElementById("totalAppointments");
    const waitingEl = document.getElementById("waitingPatients");
    const inProgressEl = document.getElementById("inProgressPatients");
    const completedEl = document.getElementById("completedPatients");

    const departmentQueuesEl = document.getElementById("departmentQueues");
    const queueDateScope = document.getElementById("queueDateScope");
    const queueScopeSubtitle = document.getElementById("queueScopeSubtitle");

    const tableBody = document.getElementById("appointmentTable");
    const emptyMessage = document.getElementById("emptyMessage");
    const tableSummary = document.getElementById("tableSummary");

    const searchInput = document.getElementById("searchInput");
    const departmentFilter = document.getElementById("departmentFilter");
    const statusFilter = document.getElementById("statusFilter");

    const logoutBtn = document.getElementById("logoutBtn");
    const refreshBtn = document.getElementById("refreshBtn");
    const exportCsvBtn = document.getElementById("exportCsvBtn");
    const resetAllBtn = document.getElementById("resetAllBtn");

    /* ------------------------------------------
       POPULATE FILTER OPTIONS
       ------------------------------------------ */

    function initFilters() {
        HH.DEPARTMENTS.forEach(function (dept) {
            const option = document.createElement("option");
            option.value = dept;
            option.textContent = dept;
            departmentFilter.appendChild(option);
        });
    }

    /* ------------------------------------------
       STATUS MUTATIONS (BY UNIQUE TOKEN)
       ------------------------------------------ */

    function updateStatusByToken(token, newStatus) {
        const appointments = HH.getAppointments();
        const target = appointments.find(function (a) {
            return a.token === token;
        });

        if (!target) return;

        // Prevent starting a second patient in the same department & date
        if (newStatus === "In Progress") {
            const existing = HH.getCurrentlyServing(
                appointments,
                target.department,
                target.date
            );
            if (existing && existing.token !== target.token) {
                HH.showToast(
                    "Complete " + existing.patientName + " (" + existing.token + ") in " +
                    target.department + " first.",
                    "error"
                );
                return;
            }
        }

        target.status = newStatus;
        target.updatedAt = new Date().toISOString();
        HH.saveAppointments(appointments);

        HH.showToast(
            target.token + " (" + target.patientName + ") marked as " + newStatus + ".",
            newStatus === "Cancelled" ? "info" : "success"
        );
        renderDashboard();
    }

    function callNextPatientForDepartment(department) {
        const appointments = HH.getAppointments();
        const filterDate = queueDateScope.value === "today" ? HH.getTodayISO() : null;

        const currentPatient = HH.getCurrentlyServing(appointments, department, filterDate);
        if (currentPatient) {
            HH.showToast(
                "Please complete " + currentPatient.patientName + " (" +
                currentPatient.token + ") in " + department + " first.",
                "error"
            );
            return;
        }

        const queue = HH.getDepartmentQueue(appointments, department, filterDate);
        if (queue.length === 0) {
            HH.showToast("No waiting patients in " + department + ".", "info");
            return;
        }

        const nextToken = queue[0].token;
        const target = appointments.find(function (a) {
            return a.token === nextToken;
        });

        if (!target) return;

        target.status = "In Progress";
        target.updatedAt = new Date().toISOString();
        HH.saveAppointments(appointments);

        HH.showToast(
            "Now calling " + target.patientName + " (" + target.token + ") — " + department,
            "success"
        );
        renderDashboard();
    }

    /* ------------------------------------------
       RENDER DEPARTMENT QUEUE CARDS
       ------------------------------------------ */

    function renderDepartmentQueues(appointments) {
        const scope = queueDateScope.value;
        const filterDate = scope === "today" ? HH.getTodayISO() : null;

        queueScopeSubtitle.textContent =
            scope === "today"
                ? "Showing today's queue (" + HH.formatDateDisplay(HH.getTodayISO()) + "), sorted by time slot."
                : "Showing all scheduled dates, ordered chronologically by date and time.";

        departmentQueuesEl.replaceChildren();

        HH.DEPARTMENTS.forEach(function (department) {
            const waitingPatients = HH.getDepartmentQueue(appointments, department, filterDate);
            const currentPatient = HH.getCurrentlyServing(appointments, department, filterDate);

            const card = document.createElement("div");
            card.className = "department-card";

            // Header row
            const top = document.createElement("div");
            top.className = "dept-card-top";

            const heading = document.createElement("h3");
            heading.textContent = department;

            const countPill = document.createElement("span");
            countPill.className = "waiting-count-pill";
            countPill.textContent = waitingPatients.length + " waiting";

            top.appendChild(heading);
            top.appendChild(countPill);
            card.appendChild(top);

            // Currently Serving highlight (with one-click Complete)
            if (currentPatient) {
                const servingBox = document.createElement("div");
                servingBox.className = "now-serving-box";

                const label = document.createElement("span");
                label.className = "now-serving-label";
                label.textContent = "Now Serving";

                const nameEl = document.createElement("div");
                nameEl.className = "now-serving-patient";
                nameEl.textContent =
                    currentPatient.token + " — " + currentPatient.patientName;

                const completeBtn = document.createElement("button");
                completeBtn.type = "button";
                completeBtn.className = "complete-current-btn";
                completeBtn.textContent = "✓ Mark Completed";
                completeBtn.addEventListener("click", function () {
                    updateStatusByToken(currentPatient.token, "Completed");
                });

                servingBox.appendChild(label);
                servingBox.appendChild(nameEl);
                servingBox.appendChild(completeBtn);
                card.appendChild(servingBox);
            }

            // Chronological waiting list
            const list = document.createElement("ul");
            list.className = "patient-queue-list";

            if (waitingPatients.length === 0) {
                const li = document.createElement("li");
                li.className = "queue-empty";
                li.textContent = "No patients waiting";
                list.appendChild(li);
            } else {
                waitingPatients.slice(0, 5).forEach(function (patient) {
                    const li = document.createElement("li");
                    li.textContent = patient.token + " — " + patient.patientName;

                    const sub = document.createElement("span");
                    sub.className = "queue-item-sub";
                    sub.textContent =
                        (scope === "all" ? HH.formatDateDisplay(patient.date) + " • " : "") +
                        HH.formatTime12Hour(patient.time) + " • " + patient.doctor;

                    li.appendChild(sub);
                    list.appendChild(li);
                });

                if (waitingPatients.length > 5) {
                    const moreLi = document.createElement("li");
                    moreLi.className = "queue-empty";
                    moreLi.textContent = "+" + (waitingPatients.length - 5) + " more waiting";
                    list.appendChild(moreLi);
                }
            }

            card.appendChild(list);

            // Call Next button
            const callBtn = document.createElement("button");
            callBtn.type = "button";
            callBtn.className = "btn btn-primary btn-sm call-next-btn";

            if (currentPatient) {
                callBtn.textContent = "Finish Current First";
                callBtn.disabled = true;
            } else if (waitingPatients.length === 0) {
                callBtn.textContent = "Call Next Patient";
                callBtn.disabled = true;
            } else {
                callBtn.textContent = "Call Next (" + waitingPatients[0].token + ")";
                callBtn.addEventListener("click", function () {
                    callNextPatientForDepartment(department);
                });
            }

            card.appendChild(callBtn);
            departmentQueuesEl.appendChild(card);
        });
    }

    /* ------------------------------------------
       RENDER APPOINTMENTS TABLE
       ------------------------------------------ */

    function getFilteredAppointments(appointments) {
        const query = searchInput.value.trim().toLowerCase();
        const dept = departmentFilter.value;
        const status = statusFilter.value;

        return appointments
            .filter(function (apt) {
                if (dept !== "all" && apt.department !== dept) return false;

                if (status === "active") {
                    if (apt.status !== "Waiting" && apt.status !== "In Progress") return false;
                } else if (status !== "all" && apt.status !== status) {
                    return false;
                }

                if (query) {
                    const haystack = [
                        apt.token,
                        apt.patientName,
                        apt.phone,
                        apt.email,
                        apt.doctor,
                        apt.department
                    ]
                        .join(" ")
                        .toLowerCase();
                    if (!haystack.includes(query)) return false;
                }

                return true;
            })
            .sort(HH.compareAppointments);
    }

    function renderAppointmentsTable(appointments) {
        const filtered = getFilteredAppointments(appointments);

        tableSummary.textContent =
            "Showing " + filtered.length + " of " + appointments.length + " total appointments.";

        tableBody.replaceChildren();
        emptyMessage.hidden = filtered.length > 0;

        filtered.forEach(function (apt) {
            const row = document.createElement("tr");

            // Token
            const tokenCell = document.createElement("td");
            const tokenStrong = document.createElement("strong");
            tokenStrong.textContent = apt.token || "-";
            tokenCell.appendChild(tokenStrong);
            row.appendChild(tokenCell);

            // Patient Name + Phone
            const patientCell = document.createElement("td");
            patientCell.className = "patient-cell";
            const nameStrong = document.createElement("strong");
            nameStrong.textContent = apt.patientName || "-";
            const phoneSmall = document.createElement("small");
            phoneSmall.textContent = apt.phone || apt.email || "";
            patientCell.appendChild(nameStrong);
            patientCell.appendChild(phoneSmall);
            row.appendChild(patientCell);

            // Department, Doctor, Date, Time
            [
                apt.department,
                apt.doctor,
                HH.formatDateDisplay(apt.date),
                HH.formatTime12Hour(apt.time)
            ].forEach(function (val) {
                const td = document.createElement("td");
                td.textContent = val || "-";
                row.appendChild(td);
            });

            // Status Badge
            const statusCell = document.createElement("td");
            statusCell.appendChild(HH.createStatusBadge(apt.status));
            row.appendChild(statusCell);

            // Smart Action Buttons (using unique token, disabled for terminal statuses)
            const actionCell = document.createElement("td");
            const actionWrap = document.createElement("div");
            actionWrap.className = "row-actions";

            if (apt.status === "Waiting") {
                const callRowBtn = document.createElement("button");
                callRowBtn.type = "button";
                callRowBtn.className = "action-btn call-row-btn";
                callRowBtn.textContent = "Call";
                callRowBtn.addEventListener("click", function () {
                    updateStatusByToken(apt.token, "In Progress");
                });

                const cancelBtn = document.createElement("button");
                cancelBtn.type = "button";
                cancelBtn.className = "action-btn cancel-btn";
                cancelBtn.textContent = "Cancel";
                cancelBtn.addEventListener("click", function () {
                    updateStatusByToken(apt.token, "Cancelled");
                });

                actionWrap.appendChild(callRowBtn);
                actionWrap.appendChild(cancelBtn);
            } else if (apt.status === "In Progress") {
                const completeBtn = document.createElement("button");
                completeBtn.type = "button";
                completeBtn.className = "action-btn complete-btn";
                completeBtn.textContent = "Complete";
                completeBtn.addEventListener("click", function () {
                    updateStatusByToken(apt.token, "Completed");
                });

                const cancelBtn = document.createElement("button");
                cancelBtn.type = "button";
                cancelBtn.className = "action-btn cancel-btn";
                cancelBtn.textContent = "Cancel";
                cancelBtn.addEventListener("click", function () {
                    updateStatusByToken(apt.token, "Cancelled");
                });

                actionWrap.appendChild(completeBtn);
                actionWrap.appendChild(cancelBtn);
            } else {
                const archived = document.createElement("span");
                archived.className = "archived-label";
                archived.textContent = "Archived";
                actionWrap.appendChild(archived);
            }

            actionCell.appendChild(actionWrap);
            row.appendChild(actionCell);

            tableBody.appendChild(row);
        });
    }

    /* ------------------------------------------
       FULL DASHBOARD RENDER
       ------------------------------------------ */

    function renderDashboard() {
        const appointments = HH.getAppointments();

        totalEl.textContent = appointments.length;
        waitingEl.textContent = appointments.filter(function (a) {
            return a.status === "Waiting";
        }).length;
        inProgressEl.textContent = appointments.filter(function (a) {
            return a.status === "In Progress";
        }).length;
        completedEl.textContent = appointments.filter(function (a) {
            return a.status === "Completed";
        }).length;

        renderDepartmentQueues(appointments);
        renderAppointmentsTable(appointments);
    }

    /* ------------------------------------------
       EVENTS & CROSS-TAB LIVE SYNC
       ------------------------------------------ */

    logoutBtn.addEventListener("click", HH.logoutAdmin);

    refreshBtn.addEventListener("click", function () {
        renderDashboard();
        HH.showToast("Dashboard refreshed.", "info");
    });

    queueDateScope.addEventListener("change", renderDashboard);
    searchInput.addEventListener("input", renderDashboard);
    departmentFilter.addEventListener("change", renderDashboard);
    statusFilter.addEventListener("change", renderDashboard);

    exportCsvBtn.addEventListener("click", function () {
        const appointments = HH.getAppointments();
        if (appointments.length === 0) {
            HH.showToast("No appointments available to export.", "error");
            return;
        }
        HH.exportAppointmentsCSV(appointments, "healthhive-appointments.csv");
        HH.showToast("Exported " + appointments.length + " appointments to CSV.", "success");
    });

    resetAllBtn.addEventListener("click", function () {
        const confirmReset = confirm(
            "WARNING: This will permanently delete ALL appointments and reset token numbers. Continue?"
        );
        if (!confirmReset) return;

        HH.resetAllAppointments();
        renderDashboard();
        HH.showToast("All appointments have been cleared.", "info");
    });

    // Real-time refresh when patients book or cancel in another browser tab
    window.addEventListener("storage", function (e) {
        if (e.key === HH.STORAGE_KEY) {
            renderDashboard();
        }
    });

    initFilters();
    renderDashboard();
})();
