import { Component, inject, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CommonModule, DatePipe, DecimalPipe } from '@angular/common';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { LocalStorageService } from 'app/core/auth/localStorage.service';
import { apiUrls } from 'app/modules/shared/services/api-url';
import { DrpService } from 'app/modules/shared/services/drp.service';
import { BaseRoutedComponent } from 'app/core/Base/base-routed/base-routed.component';
import { componentRegister } from 'app/modules/shared/services/component-register';

@Component({
    selector: 'app-department-stock',
    standalone: true,
    imports: [CommonModule, FormsModule, DatePipe, DecimalPipe],
    templateUrl: './department-stock.component.html',
    styleUrl: './department-stock.component.scss',
})
export class DepartmentStockComponent extends BaseRoutedComponent implements OnInit {
    private _http         = inject(HttpClient);
    private _localStorage = inject(LocalStorageService);
    private _drpService   = inject(DrpService);

    title = componentRegister.departmentStock.Title;
    private base = `${apiUrls.server}${apiUrls.rawMaterialStockController}`;

    departments: any[]   = [];
    departmentId: number | null = null;
    summary: any[]       = [];
    transactions: any[]  = [];
    isLoading            = false;

    get headers() {
        return new HttpHeaders({ uid: this._localStorage.uid, cid: this._localStorage.cid, eid: this._localStorage.eid });
    }

    ngOnInit() {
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
}
