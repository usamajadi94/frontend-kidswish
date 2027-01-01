import { Component, inject, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CommonModule, DatePipe, DecimalPipe } from '@angular/common';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { NzDatePickerModule } from 'ng-zorro-antd/date-picker';
import { LocalStorageService } from 'app/core/auth/localStorage.service';
import { apiUrls } from 'app/modules/shared/services/api-url';
import { DrpService } from 'app/modules/shared/services/drp.service';
import { BaseRoutedComponent } from 'app/core/Base/base-routed/base-routed.component';
import { componentRegister } from 'app/modules/shared/services/component-register';

interface BatchItemRow {
    RawMaterialID: number | null;
    Qty: number | null;
}

@Component({
    selector: 'app-manufacturing-batch',
    standalone: true,
    imports: [CommonModule, FormsModule, NzDatePickerModule, DatePipe, DecimalPipe],
    templateUrl: './manufacturing-batch.component.html',
    styleUrl: './manufacturing-batch.component.scss',
})
export class ManufacturingBatchComponent extends BaseRoutedComponent implements OnInit {
    private _http         = inject(HttpClient);
    private _localStorage = inject(LocalStorageService);
    private _drpService   = inject(DrpService);

    title = componentRegister.manufacturingBatch.Title;
    private base = `${apiUrls.server}${apiUrls.manufacturingBatchController}`;

    departments: any[]  = [];
    rawMaterials: any[] = [];
    units: any[]        = [];
    departmentId: number | null = null;
    batches: any[]      = [];
    isLoading           = false;
    isSaving            = false;
    errorMsg            = '';

    // Start new batch (Step 1)
    showStartForm = false;
    startForm: { Date: Date; OutputName: string; OutputQty: number | null; UnitID: number | null; Notes: string; Items: BatchItemRow[] } =
        this.blankStartForm();

    // Move to Step 2
    showStep2Form: any = null; // the batch row being moved, or null
    step2Form: { Date: Date; OutputQty: number | null; UnitID: number | null; Notes: string; Items: BatchItemRow[] } =
        this.blankStep2Form();

    // Hand over
    showHandoverForm: any = null; // the batch row being handed over, or null
    handoverForm: { Date: Date; DepartmentID: number | null; Qty: number | null; Notes: string } =
        this.blankHandoverForm();

    // Enter output (confirms the qty for whichever step is currently Pending)
    showOutputForm: any = null; // the batch row, or null
    outputForm: { Date: Date; OutputQty: number | null; UnitID: number | null } =
        this.blankOutputForm();

    get headers() {
        return new HttpHeaders({ uid: this._localStorage.uid, cid: this._localStorage.cid, eid: this._localStorage.eid });
    }

    // Totals of what's currently sitting with manufacturing (not yet handed over), grouped by unit
    get wipByUnit(): { UnitSymbol: string; Qty: number }[] {
        const map = new Map<string, number>();
        for (const b of this.batches) {
            const unit = b.CurrentUnitSymbol || '';
            const qty = parseFloat(b.RemainingQty || 0);
            if (qty <= 0) continue;
            map.set(unit, (map.get(unit) || 0) + qty);
        }
        return [...map.entries()].map(([UnitSymbol, Qty]) => ({ UnitSymbol, Qty }));
    }

    blankStartForm() {
        return { Date: new Date(), OutputName: '', OutputQty: null, UnitID: null, Notes: '', Items: [this.blankItem()] };
    }
    blankStep2Form() {
        return { Date: new Date(), OutputQty: null, UnitID: null, Notes: '', Items: [this.blankItem()] };
    }
    blankHandoverForm() {
        return { Date: new Date(), DepartmentID: null, Qty: null, Notes: '' };
    }
    blankOutputForm() {
        return { Date: new Date(), OutputQty: null, UnitID: null };
    }
    blankItem(): BatchItemRow {
        return { RawMaterialID: null, Qty: null };
    }

    ngOnInit() {
        this._drpService.getRawMaterialDrp().subscribe({ next: (res: any) => { this.rawMaterials = res || []; } });
        this._drpService.getUnitDrp().subscribe({ next: (res: any) => { this.units = res || []; } });
        this._drpService.getDepartmentDrp().subscribe({
            next: (res: any) => {
                this.departments = res || [];
                if (this.departments.length > 0 && !this.departmentId) {
                    this.departmentId = this.departments[0].ID;
                    this.loadAll();
                }
            },
        });
    }

    onDepartmentChange() {
        this.loadAll();
    }

    loadAll() {
        if (!this.departmentId) return;
        this.isLoading = true;
        this._http.get<any[]>(this.base, { headers: this.headers, params: { departmentId: String(this.departmentId) } }).subscribe({
            next: (res) => { this.batches = res || []; this.isLoading = false; },
            error: () => { this.isLoading = false; },
        });
    }

    // A Date object would be shifted a day back by toISOString() for PKT users, so send a plain yyyy-MM-dd.
    private localDateString(d: Date): string {
        return `${d.getFullYear()}-${('0' + (d.getMonth() + 1)).slice(-2)}-${('0' + d.getDate()).slice(-2)}`;
    }

    // ---- Start new batch ----
    openStart() {
        this.startForm = this.blankStartForm();
        this.errorMsg = '';
        this.showStartForm = true;
    }
    addStartItem() { this.startForm.Items.push(this.blankItem()); }
    removeStartItem(i: number) { if (this.startForm.Items.length > 1) this.startForm.Items.splice(i, 1); }

    saveStart() {
        const items = this.startForm.Items.filter(i => i.RawMaterialID && (i.Qty || 0) > 0);
        if (!this.startForm.OutputName.trim()) { this.errorMsg = 'Please enter what this batch produces (e.g. Glue)'; return; }
        if (items.length === 0) { this.errorMsg = 'Add at least one raw material used in this batch'; return; }
        // OutputQty is optional here — leave it blank if the output isn't known yet
        // (e.g. machines still running); it can be entered later via "Enter Output".
        this.errorMsg = '';
        this.isSaving = true;
        const payload = {
            DepartmentID: this.departmentId,
            OutputName: this.startForm.OutputName.trim(),
            Date: this.localDateString(this.startForm.Date),
            OutputQty: this.startForm.OutputQty,
            UnitID: this.startForm.UnitID,
            Notes: this.startForm.Notes,
            Items: items,
        };
        this._http.post<any>(this.base, payload, { headers: this.headers }).subscribe({
            next: () => { this.isSaving = false; this.showStartForm = false; this.loadAll(); },
            error: (err) => { this.isSaving = false; this.errorMsg = err?.error?.message || 'Save failed'; },
        });
    }

    // ---- Move to Step 2 ----
    step2Step1Items: any[] = [];

    openStep2(batch: any) {
        this.step2Form = this.blankStep2Form();
        this.step2Form.UnitID = this.units.find(u => u.Symbol === batch.Step1UnitSymbol)?.ID || null;
        this.errorMsg = '';
        this.showStep2Form = batch;
        this.step2Step1Items = [];
        this._http.get<any>(`${this.base}/${batch.ID}`, { headers: this.headers }).subscribe({
            next: (res) => { this.step2Step1Items = res?.Step1Items || []; },
        });
    }
    addStep2Item() { this.step2Form.Items.push(this.blankItem()); }
    removeStep2Item(i: number) { if (this.step2Form.Items.length > 1) this.step2Form.Items.splice(i, 1); }

    saveStep2() {
        const items = this.step2Form.Items.filter(i => i.RawMaterialID && (i.Qty || 0) > 0);
        if (items.length === 0) { this.errorMsg = 'Add at least one raw material used in this step'; return; }
        // OutputQty is optional here too — leave it blank if not known yet.
        this.errorMsg = '';
        this.isSaving = true;
        const payload = {
            Date: this.localDateString(this.step2Form.Date),
            OutputQty: this.step2Form.OutputQty,
            UnitID: this.step2Form.UnitID,
            Notes: this.step2Form.Notes,
            Items: items,
        };
        this._http.post<any>(`${this.base}/${this.showStep2Form.ID}/step2`, payload, { headers: this.headers }).subscribe({
            next: () => { this.isSaving = false; this.showStep2Form = null; this.loadAll(); },
            error: (err) => { this.isSaving = false; this.errorMsg = err?.error?.message || 'Save failed'; },
        });
    }

    // ---- Enter output (for a batch whose current step is Pending) ----
    openOutput(batch: any) {
        this.outputForm = this.blankOutputForm();
        const unitSymbol = batch.Status === 'Step2Pending' ? batch.Step2UnitSymbol : batch.Step1UnitSymbol;
        this.outputForm.UnitID = this.units.find(u => u.Symbol === unitSymbol)?.ID
            || this.units.find(u => u.Symbol === batch.Step1UnitSymbol)?.ID
            || null;
        this.errorMsg = '';
        this.showOutputForm = batch;
    }

    saveOutput() {
        if (!((this.outputForm.OutputQty || 0) > 0)) { this.errorMsg = 'Output quantity must be greater than 0'; return; }
        if (!this.outputForm.UnitID) { this.errorMsg = 'Please select a unit'; return; }
        this.errorMsg = '';
        this.isSaving = true;
        const payload = {
            Date: this.localDateString(this.outputForm.Date),
            OutputQty: this.outputForm.OutputQty,
            UnitID: this.outputForm.UnitID,
        };
        const step = this.showOutputForm.Status === 'Step2Pending' ? 'step2-output' : 'step1-output';
        this._http.post<any>(`${this.base}/${this.showOutputForm.ID}/${step}`, payload, { headers: this.headers }).subscribe({
            next: () => { this.isSaving = false; this.showOutputForm = null; this.loadAll(); },
            error: (err) => { this.isSaving = false; this.errorMsg = err?.error?.message || 'Save failed'; },
        });
    }

    // ---- Hand over ----
    openHandover(batch: any) {
        this.handoverForm = this.blankHandoverForm();
        this.handoverForm.Qty = parseFloat(batch.RemainingQty || 0) || null;
        this.errorMsg = '';
        this.showHandoverForm = batch;
    }

    saveHandover() {
        if (!this.handoverForm.DepartmentID) { this.errorMsg = 'Please select the department this is being handed over to'; return; }
        if (!((this.handoverForm.Qty || 0) > 0)) { this.errorMsg = 'Quantity must be greater than 0'; return; }
        this.errorMsg = '';
        this.isSaving = true;
        const payload = {
            DepartmentID: this.handoverForm.DepartmentID,
            Date: this.localDateString(this.handoverForm.Date),
            Qty: this.handoverForm.Qty,
            Notes: this.handoverForm.Notes,
        };
        this._http.post<any>(`${this.base}/${this.showHandoverForm.ID}/handover`, payload, { headers: this.headers }).subscribe({
            next: () => { this.isSaving = false; this.showHandoverForm = null; this.loadAll(); },
            error: (err) => { this.isSaving = false; this.errorMsg = err?.error?.message || 'Save failed'; },
        });
    }
}
