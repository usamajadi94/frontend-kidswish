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

@Component({
    selector: 'app-department-stock',
    standalone: true,
    imports: [CommonModule, FormsModule, NzDatePickerModule, DatePipe, DecimalPipe],
    templateUrl: './department-stock.component.html',
    styleUrl: './department-stock.component.scss',
})
export class DepartmentStockComponent extends BaseRoutedComponent implements OnInit {
    private _http         = inject(HttpClient);
    private _localStorage = inject(LocalStorageService);
    private _drpService   = inject(DrpService);

    title = componentRegister.departmentStock.Title;
    private base = `${apiUrls.server}${apiUrls.rawMaterialStockController}`;
    private consumptionBase = `${apiUrls.server}${apiUrls.departmentConsumptionController}`;

    departments: any[]   = [];
    employees: any[]     = [];
    rawMaterials: any[]  = [];
    products: any[]      = [];
    departmentId: number | null = null;
    summary: any[]       = [];
    transactions: any[]  = [];
    isLoading            = false;
    isSaving             = false;
    showConsumeForm      = false;
    errorMsg             = '';

    consumeForm: { Date: Date; RawMaterialID: number | null; Qty: number | null; ProductID: number | null; ConsumedBy: number | null; Notes: string } =
        this.blankConsumeForm();

    get headers() {
        return new HttpHeaders({ uid: this._localStorage.uid, cid: this._localStorage.cid, eid: this._localStorage.eid });
    }

    get departmentEmployees(): any[] {
        return this.employees.filter(e => e.DepartmentID === this.departmentId);
    }

    blankConsumeForm() {
        return { Date: new Date(), RawMaterialID: null, Qty: null, ProductID: null, ConsumedBy: null, Notes: '' };
    }

    ngOnInit() {
        this._drpService.getEmployeeDrp().subscribe({ next: (res: any) => { this.employees = res || []; } });
        this._drpService.getRawMaterialDrp().subscribe({ next: (res: any) => { this.rawMaterials = res || []; } });
        this._drpService.getProductDrp().subscribe({ next: (res: any) => { this.products = res || []; } });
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
        this._http.get<any[]>(`${this.base}/department/${this.departmentId}/summary`, { headers: this.headers }).subscribe({
            next: (res) => { this.summary = res || []; this.isLoading = false; },
            error: () => { this.isLoading = false; },
        });
        this._http.get<any[]>(`${this.base}/department/${this.departmentId}/transactions`, { headers: this.headers }).subscribe({
            next: (res) => { this.transactions = res || []; },
        });
    }

    // A Date object would be shifted a day back by toISOString() for PKT users, so send a plain yyyy-MM-dd.
    private localDateString(d: Date): string {
        return `${d.getFullYear()}-${('0' + (d.getMonth() + 1)).slice(-2)}-${('0' + d.getDate()).slice(-2)}`;
    }

    openConsume() {
        this.consumeForm = this.blankConsumeForm();
        this.errorMsg = '';
        this.showConsumeForm = true;
    }

    saveConsume() {
        const qty = +(this.consumeForm.Qty || 0);
        if (!this.consumeForm.RawMaterialID) { this.errorMsg = 'Please select a raw material'; return; }
        if (qty <= 0) { this.errorMsg = 'Quantity must be greater than 0'; return; }
        this.errorMsg = '';
        this.isSaving = true;
        const payload = {
            DepartmentID: this.departmentId,
            RawMaterialID: this.consumeForm.RawMaterialID,
            Date: this.localDateString(this.consumeForm.Date),
            Qty: qty,
            ProductID: this.consumeForm.ProductID,
            ConsumedBy: this.consumeForm.ConsumedBy,
            Notes: this.consumeForm.Notes,
        };
        this._http.post<any>(this.consumptionBase, payload, { headers: this.headers }).subscribe({
            next: () => {
                this.isSaving = false;
                this.showConsumeForm = false;
                this.loadAll();
            },
            error: (err) => { this.isSaving = false; this.errorMsg = err?.error?.message || 'Save failed'; },
        });
    }

    removeTxn(row: any) {
        if (!confirm('Delete this entry?')) return;
        const url = row.Type === 'Consumed' ? `${this.consumptionBase}/${row.ID}` : `${this.base}/${row.ID}`;
        this._http.delete(url, { headers: this.headers }).subscribe({
            next: () => { this.loadAll(); },
            error: (err) => { this.errorMsg = err?.error?.message || 'Delete failed'; },
        });
    }
}
